# Kotlinx Serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.chuakaien.aether.data.**$$serializer { *; }
-keepclassmembers class com.chuakaien.aether.data.** {
    *** Companion;
}
-keepclasseswithmembers class com.chuakaien.aether.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# Media3 / OkHttp warnings suppression
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
