plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.webapp.wrap"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.webapp.arblxmvp"
        minSdk = 24
        targetSdk = 34
        versionCode = (project.findProperty("vc") as String?)?.toIntOrNull() ?: 1
        versionName = "1.0"
    }
    signingConfigs {
        create("rel") {
            storeFile = file("release.jks")
            storePassword = "webwrap123"
            keyAlias = "app"
            keyPassword = "webwrap123"
        }
    }
    buildTypes {
        getByName("debug") { signingConfig = signingConfigs.getByName("rel") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.webkit:webkit:1.11.0")
}
