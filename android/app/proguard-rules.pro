# HawkFranklin R8 / ProGuard rules for release App Bundles
-keepattributes Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations

# Keep HawkFranklin model classes used for Firestore/UI state
-keep class com.hawkfranklin.aura.hawkfranklin.model.** { *; }

# Keep Firebase & Google Play Services reflection-accessed classes
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**

# Keep Kotlin Coroutines / Metadata
-keepclassmembers class kotlinx.coroutines.** { *; }
-dontwarn kotlinx.coroutines.**
