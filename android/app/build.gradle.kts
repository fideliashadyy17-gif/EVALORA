plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val policyFile = rootProject.file("../lockdown/policy.json")
if (!policyFile.isFile) {
    throw GradleException("Single lockdown policy is missing: ${policyFile.absolutePath}")
}
val policyText = policyFile.readText()
fun policyString(block: String, key: String): String =
    Regex("\"$key\"\\s*:\\s*\"([^\"]+)\"").find(block)?.groupValues?.get(1)
        ?: throw GradleException("Missing \"$key\" in $policyFile")
// Match the exact JSON object keys: the bare string "android" also appears in
// attestation.platforms, which previously made Gradle read the Windows version.
val androidBlock = policyText.substringAfter("\"android\": {").substringBefore("\"ipad\": {")
val applicationIdValue = policyString(androidBlock, "application_id")
val versionNameValue = policyString(androidBlock, "current_version")
val versionCodeValue = versionNameValue.split(".").let { parts ->
    val major = (parts.getOrNull(0) ?: "1").toIntOrNull() ?: 1
    val minor = (parts.getOrNull(1) ?: "0").toIntOrNull() ?: 0
    val patch = (parts.getOrNull(2) ?: "0").toIntOrNull() ?: 0
    // Shipped v1.0.0 accidentally had versionCode 10103 (Windows 1.1.3).
    // Keep v1.0.1 strictly monotonic above it so Android accepts the upgrade.
    major * 100000 + minor * 1000 + patch
}

fun envOrNull(name: String): String? = System.getenv(name)?.takeIf { it.isNotBlank() }

android {
    namespace = applicationIdValue
    compileSdk = 35

    defaultConfig {
        applicationId = applicationIdValue
        minSdk = 26
        targetSdk = 35
        versionCode = versionCodeValue
        versionName = versionNameValue
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        create("release") {
            val keystorePath = envOrNull("EVALORA_KEYSTORE_PATH")
            val storePass = envOrNull("EVALORA_KEYSTORE_PASSWORD")
            val alias = envOrNull("EVALORA_KEY_ALIAS")
            val keyPass = envOrNull("EVALORA_KEY_PASSWORD")
            if (keystorePath != null && storePass != null && alias != null && keyPass != null) {
                val file = rootProject.file(keystorePath)
                if (!file.isFile) throw GradleException("EVALORA_KEYSTORE_PATH does not point to a keystore file: ${file.absolutePath}")
                storeFile = file
                storePassword = storePass
                keyAlias = alias
                keyPassword = keyPass
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            val hasReleaseSigning = envOrNull("EVALORA_KEYSTORE_PATH") != null &&
                envOrNull("EVALORA_KEYSTORE_PASSWORD") != null &&
                envOrNull("EVALORA_KEY_ALIAS") != null &&
                envOrNull("EVALORA_KEY_PASSWORD") != null
            // Fail closed: never publish an unsigned APK.
            signingConfig = if (hasReleaseSigning) signingConfigs.getByName("release") else null
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        buildConfig = true
    }
    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("org.bouncycastle:bcprov-jdk18on:1.78.1")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test:runner:1.6.1")
}

val generatedAssetsDir = layout.buildDirectory.dir("generated/lockdown-assets")
tasks.register<Copy>("copyLockdownPolicy") {
    // LockdownPolicy.loadFromAssets() reads assets/lockdown_policy.json.
    from(policyFile)
    rename("policy.json", "lockdown_policy.json")
    into(generatedAssetsDir)
}

// The APK bundles the exact same policy.json used by Windows and the web app.
android.sourceSets.getByName("main").assets.srcDir(generatedAssetsDir)
tasks.named("preBuild") { dependsOn("copyLockdownPolicy") }
