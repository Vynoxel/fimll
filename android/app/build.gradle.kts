import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Khoá ký bản phát hành: đọc từ android/keystore.properties (KHÔNG đưa lên git) hoặc biến môi trường khi build trên CI
val ks = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun prop(k: String, env: String) = ks.getProperty(k) ?: System.getenv(env)

android {
    namespace = "app.netchill"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.netchill"
        minSdk = 24
        targetSdk = 35
        versionCode = 34
        versionName = "2.5.4"
        // Địa chỉ web mặc định (đổi được trong ứng dụng)
        // Chạy thử với máy chủ trên máy tính: gradle -PncServer=http://10.0.2.2:8787 assemblePhoneDebug
        buildConfigField("String", "DEFAULT_SERVER", "\"${(project.findProperty("ncServer") as String?) ?: "https://netchill.id.vn"}\"")
    }

    // Hai bản: "phone" (điện thoại, máy tính bảng, TV box) và "switch" (LineageOS cho Nintendo Switch).
    // Cùng applicationId + chữ ký → cài đè qua lại được, không mất đăng nhập.
    flavorDimensions += "device"
    productFlavors {
        create("phone") {
            dimension = "device"
            buildConfigField("boolean", "SWITCH", "false")
            manifestPlaceholders["mainOrientation"] = "unspecified"
        }
        create("switch") {
            dimension = "device"
            versionNameSuffix = "-switch"
            buildConfigField("boolean", "SWITCH", "true")
            // Màn Switch luôn nằm ngang (cầm tay lẫn cắm dock)
            manifestPlaceholders["mainOrientation"] = "sensorLandscape"
        }
    }

    signingConfigs {
        create("release") {
            val file = prop("storeFile", "NC_KEYSTORE")
            if (file != null) {
                storeFile = rootProject.file(file)
                storePassword = prop("storePassword", "NC_KEYSTORE_PASSWORD")
                keyAlias = prop("keyAlias", "NC_KEY_ALIAS")
                keyPassword = prop("keyPassword", "NC_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (prop("storeFile", "NC_KEYSTORE") != null) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    packaging { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.02.00")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.media3:media3-exoplayer:1.5.1")
    implementation("androidx.media3:media3-ui:1.5.1")
    implementation("androidx.media3:media3-datasource-okhttp:1.5.1")
    implementation("androidx.media3:media3-database:1.5.1")
    implementation("androidx.media3:media3-transformer:1.5.1")
    implementation("androidx.media3:media3-effect:1.5.1")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.coil-kt:coil-compose:2.7.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // Thông báo tập mới chạy nền (kể cả khi đóng ứng dụng) + hồ sơ khởi động nhanh (Baseline Profile của Compose)
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("androidx.profileinstaller:profileinstaller:1.4.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303") // JSONObject thật cho kiểm thử (bản Android chỉ là khung rỗng)
}
