use libloading::Library;
use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Sender};
use std::thread;

#[repr(C)]
#[derive(Default)]
struct LibvlcMediaStats {
    i_read_bytes: c_int,
    f_input_bitrate: f32,
    i_demux_read_bytes: c_int,
    f_demux_bitrate: f32,
    i_demux_corrupted: c_int,
    i_demux_discontinuity: c_int,
    i_decoded_video: c_int,
    i_decoded_audio: c_int,
    i_displayed_pictures: c_int,
    i_lost_pictures: c_int,
    i_played_abuffers: c_int,
    i_lost_abuffers: c_int,
    i_sent_packets: c_int,
    i_sent_bytes: c_int,
    f_send_bitrate: f32,
}

#[derive(Debug, Clone)]
pub struct VlcSnapshot {
    pub state: i32,
    pub now_playing: Option<String>,
    pub input_kbs: Option<f32>,
    pub stream_kbps: Option<u32>,
    pub read_bytes: u64,
}

enum AudioCmd {
    Play {
        url: String,
        volume: i32,
        muted: bool,
    },
    Stop,
    SetPause(bool),
    SetVolume(i32),
    SetMute(bool),
    Query(Sender<VlcSnapshot>),
}

#[derive(Clone)]
pub struct AudioHandle {
    tx: Sender<AudioCmd>,
    pub available: bool,
    pub engine_path: Option<String>,
}

type FnNew = unsafe extern "C" fn(c_int, *const *const c_char) -> *mut c_void;
type FnRelease = unsafe extern "C" fn(*mut c_void);
type FnMediaNewLoc = unsafe extern "C" fn(*mut c_void, *const c_char) -> *mut c_void;
type FnMediaGetMeta = unsafe extern "C" fn(*mut c_void, c_int) -> *mut c_char;
type FnMediaGetStats = unsafe extern "C" fn(*mut c_void, *mut LibvlcMediaStats) -> c_int;
type FnFree = unsafe extern "C" fn(*mut c_void);
type FnMpNew = unsafe extern "C" fn(*mut c_void) -> *mut c_void;
type FnMpSetMedia = unsafe extern "C" fn(*mut c_void, *mut c_void);
type FnMpPlay = unsafe extern "C" fn(*mut c_void) -> c_int;
type FnMpSetPause = unsafe extern "C" fn(*mut c_void, c_int);
type FnMpStop = unsafe extern "C" fn(*mut c_void);
type FnMpGetState = unsafe extern "C" fn(*mut c_void) -> c_int;
type FnAudioSetVol = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;
type FnAudioSetMute = unsafe extern "C" fn(*mut c_void, c_int);

struct VlcApi {
    _core_lib: Option<Library>,
    _vlc_lib: Library,
    libvlc_new: FnNew,
    libvlc_release: FnRelease,
    libvlc_media_new_location: FnMediaNewLoc,
    libvlc_media_release: FnRelease,
    libvlc_media_get_meta: FnMediaGetMeta,
    libvlc_media_get_stats: FnMediaGetStats,
    libvlc_free: FnFree,
    libvlc_media_player_new: FnMpNew,
    libvlc_media_player_release: FnRelease,
    libvlc_media_player_set_media: FnMpSetMedia,
    libvlc_media_player_play: FnMpPlay,
    libvlc_media_player_set_pause: FnMpSetPause,
    libvlc_media_player_stop: FnMpStop,
    libvlc_media_player_get_state: FnMpGetState,
    libvlc_audio_set_volume: FnAudioSetVol,
    libvlc_audio_set_mute: FnAudioSetMute,
}

fn find_vlc_dir() -> Option<PathBuf> {
    if let Ok(custom) = std::env::var("VLC_DIR") {
        let p = PathBuf::from(custom);
        if p.exists() {
            return Some(p);
        }
    }

    #[cfg(target_os = "windows")]
    {
        for dir in [
            r"C:\Program Files\VideoLAN\VLC",
            r"C:\Program Files (x86)\VideoLAN\VLC",
        ] {
            let p = PathBuf::from(dir);
            if p.join("libvlc.dll").exists() {
                return Some(p);
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        for dir in [
            "/Applications/VLC.app/Contents/MacOS/lib",
            "/opt/homebrew/lib",
            "/usr/local/lib",
        ] {
            let p = PathBuf::from(dir);
            if p.join("libvlc.dylib").exists() {
                return Some(p);
            }
        }
    }

    None
}

unsafe fn load_vlc_api(dir: &Path) -> Result<VlcApi, String> {
    #[cfg(target_os = "windows")]
    let plugins_dir = dir.join("plugins");
    #[cfg(target_os = "macos")]
    let plugins_dir = dir
        .parent()
        .map(|p| p.join("plugins"))
        .unwrap_or_else(|| dir.join("plugins"));

    if plugins_dir.exists() {
        std::env::set_var("VLC_PLUGIN_PATH", &plugins_dir);
    }

    #[cfg(target_os = "windows")]
    let core_lib = {
        let core_path = dir.join("libvlccore.dll");
        if core_path.exists() {
            Some(Library::new(&core_path).map_err(|e| format!("libvlccore.dll load failed: {e}"))?)
        } else {
            None
        }
    };
    #[cfg(not(target_os = "windows"))]
    let core_lib: Option<Library> = None;

    #[cfg(target_os = "windows")]
    let vlc_lib_path = dir.join("libvlc.dll");
    #[cfg(target_os = "macos")]
    let vlc_lib_path = dir.join("libvlc.dylib");
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let vlc_lib_path = dir.join("libvlc.so");

    let vlc_lib =
        Library::new(&vlc_lib_path).map_err(|e| format!("libvlc load failed: {e}"))?;

    macro_rules! sym {
        ($name:expr, $ty:ty) => {
            *vlc_lib
                .get::<$ty>($name)
                .map_err(|e| format!("Missing symbol {}: {e}", std::str::from_utf8($name).unwrap_or("")))?
        };
    }

    Ok(VlcApi {
        libvlc_new: sym!(b"libvlc_new\0", FnNew),
        libvlc_release: sym!(b"libvlc_release\0", FnRelease),
        libvlc_media_new_location: sym!(b"libvlc_media_new_location\0", FnMediaNewLoc),
        libvlc_media_release: sym!(b"libvlc_media_release\0", FnRelease),
        libvlc_media_get_meta: sym!(b"libvlc_media_get_meta\0", FnMediaGetMeta),
        libvlc_media_get_stats: sym!(b"libvlc_media_get_stats\0", FnMediaGetStats),
        libvlc_free: sym!(b"libvlc_free\0", FnFree),
        libvlc_media_player_new: sym!(b"libvlc_media_player_new\0", FnMpNew),
        libvlc_media_player_release: sym!(b"libvlc_media_player_release\0", FnRelease),
        libvlc_media_player_set_media: sym!(b"libvlc_media_player_set_media\0", FnMpSetMedia),
        libvlc_media_player_play: sym!(b"libvlc_media_player_play\0", FnMpPlay),
        libvlc_media_player_set_pause: sym!(b"libvlc_media_player_set_pause\0", FnMpSetPause),
        libvlc_media_player_stop: sym!(b"libvlc_media_player_stop\0", FnMpStop),
        libvlc_media_player_get_state: sym!(b"libvlc_media_player_get_state\0", FnMpGetState),
        libvlc_audio_set_volume: sym!(b"libvlc_audio_set_volume\0", FnAudioSetVol),
        libvlc_audio_set_mute: sym!(b"libvlc_audio_set_mute\0", FnAudioSetMute),
        _core_lib: core_lib,
        _vlc_lib: vlc_lib,
    })
}

unsafe fn read_meta(api: &VlcApi, media: *mut c_void, meta_id: c_int) -> Option<String> {
    if media.is_null() {
        return None;
    }
    let ptr = (api.libvlc_media_get_meta)(media, meta_id);
    if ptr.is_null() {
        return None;
    }
    let text = CStr::from_ptr(ptr).to_string_lossy().trim().to_string();
    (api.libvlc_free)(ptr as *mut c_void);
    if text.is_empty() {
        None
    } else {
        Some(text)
    }
}

impl AudioHandle {
    pub fn start() -> Self {
        let dir = find_vlc_dir();
        let engine_path = dir.as_ref().map(|p| p.display().to_string());
        let (tx, rx) = mpsc::channel::<AudioCmd>();
        let (ready_tx, ready_rx) = mpsc::channel::<bool>();

        thread::spawn(move || {
            let api_opt = dir.as_ref().and_then(|d| unsafe { load_vlc_api(d).ok() });
            let Some(api) = api_opt else {
                let _ = ready_tx.send(false);
                while let Ok(cmd) = rx.recv() {
                    if let AudioCmd::Query(reply) = cmd {
                        let _ = reply.send(VlcSnapshot {
                            state: 0,
                            now_playing: None,
                            input_kbs: None,
                            stream_kbps: None,
                            read_bytes: 0,
                        });
                    }
                }
                return;
            };

            let arg1 = CString::new("--no-video").unwrap();
            let arg2 = CString::new("--quiet").unwrap();
            let arg3 = CString::new("--network-caching=800").unwrap();
            let args = [arg1.as_ptr(), arg2.as_ptr(), arg3.as_ptr()];

            let instance = unsafe { (api.libvlc_new)(args.len() as c_int, args.as_ptr()) };
            if instance.is_null() {
                let _ = ready_tx.send(false);
                return;
            }
            let player = unsafe { (api.libvlc_media_player_new)(instance) };
            let _ = ready_tx.send(!player.is_null());

            let mut current_media: *mut c_void = std::ptr::null_mut();

            while let Ok(cmd) = rx.recv() {
                unsafe {
                    match cmd {
                        AudioCmd::Play { url, volume, muted } => {
                            if !player.is_null() {
                                (api.libvlc_media_player_stop)(player);
                            }
                            if !current_media.is_null() {
                                (api.libvlc_media_release)(current_media);
                                current_media = std::ptr::null_mut();
                            }
                            if let Ok(c_url) = CString::new(url) {
                                let media = (api.libvlc_media_new_location)(instance, c_url.as_ptr());
                                if !media.is_null() {
                                    (api.libvlc_media_player_set_media)(player, media);
                                    (api.libvlc_audio_set_volume)(player, volume.clamp(0, 100));
                                    (api.libvlc_audio_set_mute)(player, if muted { 1 } else { 0 });
                                    (api.libvlc_media_player_play)(player);
                                    current_media = media;
                                }
                            }
                        }
                        AudioCmd::Stop => {
                            if !player.is_null() {
                                (api.libvlc_media_player_stop)(player);
                            }
                            if !current_media.is_null() {
                                (api.libvlc_media_release)(current_media);
                                current_media = std::ptr::null_mut();
                            }
                        }
                        AudioCmd::SetPause(paused) => {
                            if !player.is_null() {
                                (api.libvlc_media_player_set_pause)(player, if paused { 1 } else { 0 });
                            }
                        }
                        AudioCmd::SetVolume(vol) => {
                            if !player.is_null() {
                                (api.libvlc_audio_set_volume)(player, vol.clamp(0, 100));
                            }
                        }
                        AudioCmd::SetMute(muted) => {
                            if !player.is_null() {
                                (api.libvlc_audio_set_mute)(player, if muted { 1 } else { 0 });
                            }
                        }
                        AudioCmd::Query(reply) => {
                            let state = if !player.is_null() {
                                (api.libvlc_media_player_get_state)(player)
                            } else {
                                0
                            };
                            // 12 = libvlc_meta_NowPlaying
                            let now_playing = read_meta(&api, current_media, 12);
                            let (input_kbs, stream_kbps, read_bytes) = if !current_media.is_null() {
                                let mut stats = LibvlcMediaStats::default();
                                let ok = (api.libvlc_media_get_stats)(current_media, &mut stats);
                                if ok != 0 {
                                    // libVLC reports f_input_bitrate & f_demux_bitrate in bytes/ms (= KB/s)
                                    let raw_in = if stats.f_input_bitrate > 0.0001 {
                                        Some(stats.f_input_bitrate * 1000.0)
                                    } else {
                                        None
                                    };
                                    let raw_demux_kbps = if stats.f_demux_bitrate > 0.0001 {
                                        Some((stats.f_demux_bitrate * 8000.0).round() as u32)
                                    } else if stats.f_input_bitrate > 0.0001 {
                                        Some((stats.f_input_bitrate * 8000.0).round() as u32)
                                    } else {
                                        None
                                    };
                                    (raw_in, raw_demux_kbps, stats.i_read_bytes.max(0) as u64)
                                } else {
                                    (None, None, 0)
                                }
                            } else {
                                (None, None, 0)
                            };
                            let _ = reply.send(VlcSnapshot {
                                state,
                                now_playing,
                                input_kbs,
                                stream_kbps,
                                read_bytes,
                            });
                        }
                    }
                }
            }

            unsafe {
                if !player.is_null() {
                    (api.libvlc_media_player_stop)(player);
                    (api.libvlc_media_player_release)(player);
                }
                if !current_media.is_null() {
                    (api.libvlc_media_release)(current_media);
                }
                (api.libvlc_release)(instance);
            }
        });

        let available = ready_rx.recv().unwrap_or(false);
        Self {
            tx,
            available,
            engine_path,
        }
    }

    pub fn play(&self, url: &str, volume: i32, muted: bool) {
        let _ = self.tx.send(AudioCmd::Play {
            url: url.to_string(),
            volume,
            muted,
        });
    }

    pub fn stop(&self) {
        let _ = self.tx.send(AudioCmd::Stop);
    }

    pub fn set_pause(&self, paused: bool) {
        let _ = self.tx.send(AudioCmd::SetPause(paused));
    }

    pub fn set_volume(&self, volume: i32) {
        let _ = self.tx.send(AudioCmd::SetVolume(volume));
    }

    pub fn set_mute(&self, muted: bool) {
        let _ = self.tx.send(AudioCmd::SetMute(muted));
    }

    pub fn query(&self) -> VlcSnapshot {
        let (reply_tx, reply_rx) = mpsc::channel();
        if self.tx.send(AudioCmd::Query(reply_tx)).is_err() {
            return VlcSnapshot {
                state: 0,
                now_playing: None,
                input_kbs: None,
                stream_kbps: None,
                read_bytes: 0,
            };
        }
        reply_rx.recv().unwrap_or(VlcSnapshot {
            state: 0,
            now_playing: None,
            input_kbs: None,
            stream_kbps: None,
            read_bytes: 0,
        })
    }
}
