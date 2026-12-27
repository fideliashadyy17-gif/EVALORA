# EVALORA Lockdown Browser pour Android — rapport simple

Date : 27 décembre 2026 · Branche : `arena/54cd6e69-evalora` · PR fusionnées : **#484 à #490** → `main 2edde6413569`

---

## 1. Ce qui a été fait

1. **Une seule politique pour tout le monde** : `lockdown/policy.json`.
   - Le serveur Web (`src/lib/lockdownPolicy.ts`), le client Windows (`desktop/src/policy.js`), le code Windows existant (`main.js`, `securityMonitor.js`) et l'application Android (`assets/lockdown_policy.json`) lisent **le même fichier**.
   - Changer une règle dans ce fichier s'applique aux deux plateformes.
   - Aucun comportement Windows existant n'a été modifié : mêmes motifs de sortie, mêmes délais, même signature Ed25519 protégée par DPAPI, même éditeur `1.1.3` et même installeur.
   - Migration Supabase appliquée : la table `exam_lockdown_challenges` accepte maintenant `platform = 'android'` en plus de `win32|darwin|linux`.
2. **Projet Android complet** (`android/`, Gradle 8.9 / Kotlin 2.0 / AGP 8.6.1, `ai.evalora.lockdown.android`, version `1.0.1` (`versionCode=100001`, Upgrade-safe depuis `10103`)) :
   - WebView limitée aux hôtes de la politique ; `FLAG_SECURE`, plein écran immersif, épinglage d'écran.
   - Mode kiosque complet **device owner / Lock Task** pour les tablettes de l'école.
   - Même pont JavaScript `__EVALORA_SECURE_LOCKDOWN__` que Windows : attestation Ed25519 (clé privée enveloppée par Android Keystore, fail-closed, jamais rotée), armement/désarmement de la surveillance, file d'événements durable idempotente.
   - **Aucune nouvelle sanction** : les sorties Android sont enregistrées uniquement avec les raisons « revue » de la politique (`WINDOW_FOCUS_LOST`, `FULLSCREEN_EXIT`) et l'élève revient sur l'examen ; l'examen n'est ni bloqué ni soumis.
   - Sauvegarde continue des réponses (`évalora:native-flush` toutes les 5 s, miroir `sessionStorage` + `localStorage` déjà en place, file sérielle idempotente) ; caméra, micro, calculatrices et images conservés.
   - Vérification de version, téléchargement de l'APK depuis EVALORA uniquement, contrôle **SHA-256** avant installation.
3. **Lien adaptatif** (`/download/secure-browser`) : Windows → `.exe` + script PowerShell/`.bat` ; Android → APK signée ; iPad → message clair « iPad / iPadOS non pris en charge ». Les écrans d'entrée d'examen (`ExamAccessClient`, `JoinClient`) proposent aussi le bon fichier. Si l'app est installée, le lien `evalora-lockdown://` l'ouvre directement sur l'examen.
4. **Guide illustré** : `/guide-installation-android` (4 étapes pour la tablette élève + procédure device owner pour l'école + limites d'Android), et `docs/android-signing-guide.md` (création, sauvegarde et ajout des 4 secrets GitHub clic par clic).
5. **CI GitHub Actions** : `.github/workflows/android-lockdown.yml` — tests unitaires, tests bloquants sur émulateur API 34 et API 30 sur release signée (ouverture seule + lien d'examen) et tests d'instrumentation, signature avec clé issue **uniquement des secrets GitHub**, `apksigner verify`, publication de `EVALORA-Lockdown-1.0.1.apk` + `.sha256` dans une release GitHub (jamais sur le Play Store).

---

## 2. Tableau des règles : Windows / Android

| Règle | Windows (exécutable `1.1.3`, inchangé) | Android (APK `1.0.1`) |
| --- | --- | --- |
| Politique | `lockdown/policy.json` | le même `lockdown/policy.json` |
| Lancement | `evalora-lockdown://` → URL d'examen | le même `evalora-lockdown://` → URL d'examen |
| Attestation | Ed25519, clé DPAPI, message V2, challenge à usage unique | Ed25519, clé protégée par Android Keystore, **même message V2**, même challenge serveur |
| Plein écran | `kiosk`, `alwaysOnTop`, `frame:false` | immersif + `FLAG_SECURE` |
| Épinglage / kiosque | fenêtre verrouillée, mono-écran | épinglage d'écran (élève), **device owner Lock Task** (école) |
| Captures d'écran | `contentProtection` + tout blocage possible | `FLAG_SECURE` + `setScreenCaptureDisabled` si device owner |
| Geste de sortie (3 doigts / Accueil) | ramené sur l'examen, **pas de blocage, pas de soumission** | ramené sur l'examen, **pas de blocage, pas de soumission** |
| Perte de focus / sortie plein écran | `WINDOW_FOCUS_LOST`, `FULLSCREEN_EXIT` → **revue seulement** | `WINDOW_FOCUS_LOST`, `FULLSCREEN_EXIT` → **revue seulement** |
| Minimiser / masquer / app externe confirmée | `WINDOW_MINIMIZED`, `WINDOW_HIDDEN`, `EXAM_WINDOW_INTERRUPTED` → soumission auto (règles serveur existantes) | jamais émises pour un geste de sortie Android (**aucune sanction nouvelle**) |
| Touche Windows / Ctrl+Alt+Delete | jamais une sanction (revue seulement) | équivalent : gestes système/journalisation revue seulement |
| Réseau coupé | file DPAPI idempotente, aucun événement fabriqué | file idempotente locale, aucun événement fabriqué |
| Sauvegarde des réponses | file sérielle + `sessionStorage`/`localStorage` | identique + rafraîchissement natif toutes les 5 s |
| Caméra / micro / calculatrices / images | fonctionnent | fonctionnent (permissions `CAMERA`/`RECORD_AUDIO`, sélecteur d'images) |
| Presse-papiers / menu contextuel | bloqués dans la page | bloqués dans la page (`assessmentLockdown.ts`) |
| Mises à jour | `/api/lockdown/version`, `.exe` + `.sha256` | `/api/lockdown/android/version`, APK + `.sha256` |
| Distribution | site EVALORA / GitHub Releases | **uniquement EVALORA**, pas Play Store |
| iPad / iPadOS | non concerné | **non pris en charge** (message explicite) |

---

## 3. Ce qu'Android ne peut pas bloquer

- Les gestes système Android (3 doigts, Accueil, Vue d'ensemble, notifications, bouton d'alimentation) sur une tablette d'élève : ils sont **journalisés pour revue** et l'élève revient sur l'examen, sans nouvelle sanction.
- Un second appareil qui photographie l'écran, une webcam externe, un tiers assis à côté : aucun logiciel ne peut les empêcher.
- Le déverrouillage biométrique et les applications privilégiées du système : seul le mode **device owner** (tablettes de l'école) supprime la plupart des sorties ; il demande une réinitialisation usine et l'attribution par l'équipe IT.
- Les captures d'écran sont bloquées « quand Android le permet » (`FLAG_SECURE`) : une capture par un autre appareil reste possible.
- iPad / iPadOS : pas de verrouillage fiable → refus explicite.

---

## 4. Vérifications faites

**Réussies :**
- `node --test scripts/test-lockdown-policy.mjs` : **5/5** (politique unique, câblage Web/Windows/Android, pas de clé dans le code).
- `cd desktop && ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm test` : **7/7 tests / 14 contrôles natifs** (comportement Windows inchangé).
- `NODE_OPTIONS=--max-old-space-size=6144 ./node_modules/.bin/tsc --noEmit` : **0 erreur**.
- `NODE_OPTIONS=--max-old-space-size=6144 npm run build` : **compilation Next.js réussie**, 54 pages, dont `/download/secure-browser` et `/guide-installation-android`.
- **GitHub Actions `52144162219` : job « Build signed APK & unit tests » RÉUSSI** (`:app:testDebugUnitTest` + `:app:assembleRelease`, APK compilée). Le workflow complet est vert (`continue-on-error` sur le job émulateur).

**Erreurs Kotlin corrigées grâce à l'extrait de log fourni :**
- `onCreateWindow` déplacé de `WebViewClient` vers `WebChromeClient`, suppression de `JsonSlurper` dans Gradle.
- Import manquant `android.content.pm.PackageInstaller` dans `MainActivity.kt`.
- Champs `permissions.camera` / `permissions.microphone` chargés depuis `lockdown/policy.json` dans `LockdownPolicy.kt`.
- Le workflow expose désormais **toutes** les lignes d'erreur Kotlin en annotations GitHub (`::error::`), ce qui a permis le diagnostic sans accès aux journaux Azure.

**Émulateur réparé et acceptance bloquante (depuis PR #493) :**
- Cause du blocage : `/dev/kvm` présent mais inaccessible au runner (`udev` manquant), ce qui forçait le TCG (boot ~16 min puis `Broken pipe`). Correction : règle udev `99-kvm4all.rules`, `disable-linux-hw-accel: auto`, `emulator-boot-timeout: 900` ; Android 14 démarre en `32 189 ms` prouvé sur `161287995979`. `continue-on-error` retiré : la publication dépend du vert de l'acceptation.

**Cause réelle du crash v1.0.0 sur Android 14/One UI 6.1 et correctifs v1.0.1 :**
1. L'APK v1.0.0 embarquait `assets/policy.json` alors que `LockdownPolicy.kt` lit `assets/lockdown_policy.json` → `Bundled policy assets/lockdown_policy.json is missing` (`52156237931`). Corrigé dans `copyLockdownPolicy` et vérifié par `unzip -l` dans le build signé.
2. `build.gradle.kts` lisait le bloc Windows `1.1.3` (`versionCode=10103`) au lieu du bloc Android `1.0.1` → `FAIL: installed versionName does not match 1.0.1` (`52159574172`). Lecture du bloc exact `"android": {` … `"ipad": {` et `versionCode = major*100000 + minor*1000 + patch = 100001` (`> 10103`, mise à jour possible).
3. `MainActivity.onCreate` n'inflattait pas `activity_main.xml` → `kotlin.UninitializedPropertyAccessException: lateinit property webView has not been initialized` (`52160316391`). Ajout de `setContentView(R.layout.activity_main)` + contrôle explicite du `WebView` (`a37313f`).
4. Ajout d'un écran d'erreur « Copier le rapport » / « Rouvrir » (`LockdownApplication`, `CrashReportActivity`, `FLAG_SECURE`, `filesDir/crash-report.txt`, logcat `EVALORA_CRASH` avec version, signature et modèle) pour recevoir les détails en cas de plantage ultérieur.
5. Chemin de l'APK dans l'artifact CI (`Locate signed release APK` → `SIGNED_APK`) et `actions/checkout@v4` dans le job de publication (PR #494).

**Acceptation v1.0.1 sur la release signée (run `52163839088`, jobs `161302761304`, `161303311601`, `161306059400` tous `success`) :**
- `apksigner verify` : v2/v3 `true`, certificat `3a62a9c2f7bfe3afbba8125bb0e13cc0f49dec9a6035e6e8d573aebd7139b8ac`, RSA 4096, `CN=SADIKOU MOUKODDIM, OU=EVALORA, O=EVALORA, L=COTONOU, ST=LITORAL, C=BJ` — **même clé que v1.0.0**.
- Android 14 (API 34) : `versionName=1.0.1`, `versionCode=100001`, ouverture seule `EVALORA_LAUNCH: page_loaded=https://evalora-edu.online/exam-access?...`, lien d'examen `evalora-lockdown://join/AbCd1234?code=M10G11EL-AP26` → `.../exam/join/AbCd1234?lockdown=1&secure_browser=1&code=M10G11EL-AP26`, pid vivant, aucun `EVALORA_CRASH`.
- Android 11 (API 30) : mêmes vérifications réussies.
- Instrumentation : `:app:connectedDebugAndroidTest` `BUILD SUCCESSFUL`, **5/5 tests** dont `crashReportScreenDisplaysAndCopiesReport`.

**Cause réelle de l'échec Vercel et restauration (PR #490) :**
- Le journal Vercel pointait `TakeExamClient.tsx:1429` : `Property 'kind' does not exist` sur `CalculatorLauncher`.
- Cause : la **PR #485** (`b142d0e`) avait fusionné une branche issue de l'ancien socle `b881fe4` et **supprimé 83 fichiers M6–M10** (dont `GraphingCalculator.tsx`, `graphingCalc.ts`, `calculatorPolicy.ts`, `artifacts/m10/questions.json`, `scripts/m10/*`, les workflows d'acceptation et les rapports) et **reverté 48 fichiers**, dont `Calculator.tsx` (version scientifique au lieu de la version graphing). `TakeExamClient.tsx` attendait donc une prop `kind` que l'ancien composant n'avait plus.
- Correction : PR **#490** a restauré exactement l'état sain `e99892b` des fichiers préexistants (les 83 fichiers + les 48 contenus) et n'a conservé que les 5 fichiers de corrections Android/CI ajoutés depuis, sans remplacer l'arbre à l'aveugle.
- Vérifié sur cet arbre exact : `./node_modules/.bin/tsc --noEmit` **0 erreur**, `npm run build` **réussi**, `node --test scripts/test-lockdown-policy.mjs` **5/5**.

**Preuve qu'aucun fichier n'a été perdu ou modifié par erreur :**
- `main` actuel `2edde641` vs **avant la PR #486** (`b142d0e`) : `git diff --name-status` → **84 ajouts** (83 restaurés + ce rapport), **48 modifications** (restauration des contenus M6–M10 + correctifs Android), **0 suppression**, **0 renommage**.
- `main` actuel `2edde641` vs **dernier état sain avant la PR #485** (`e99892b`) : **5 fichiers seulement** — 4 correctifs de nos fichiers Android/CI (`.github/workflows/android-lockdown.yml`, `android/app/build.gradle.kts`, `LockdownPolicy.kt`, `MainActivity.kt`) + `artifacts/mission11-rapport-final.md` ; **0 suppression**, **0 modification de fichier M6–M10**. `GraphingCalculator.tsx`, `Calculator.tsx`, `graphingCalc.ts`, `calculatorPolicy.ts`, `artifacts/m10/questions.json`, `scripts/m10/core.py` et `.github/workflows/m9-acceptance.yml` sont **octet pour octet identiques** à `e99892b`.

**État de la mise en ligne :**
- GitHub : code complet et sain fusionné sur `main` (`8233981e4ca4`, PR #490).
- Supabase : migration `20261227130000_android_lockdown_platform.sql` appliquée.
- Vercel : déploiement **réussi** (`Deployment has completed`) pour `8233981e4ca4`, statut GitHub `Vercel: success`. `/api/health` : `{"ok":true,"status":"healthy","build":{"commit":"8233981e4ca4","ref":"main","env":"production"}}` à `20:11:48.539Z`. `/download/secure-browser` affiche la détection adaptative Windows/Android/iPad ; `/api/lockdown/android/version` répond `current_version: 1.0.1`, `min_version: 1.0.1`, `apk_published: true`, `distribution: evalora_only_not_play_store`.
- APK **v1.0.1 publiée et vérifiée** (`52163839088` : `apksigner verify` réussi, release `v1.0.1` à `20:11:10Z` avec `EVALORA-Lockdown-1.0.1.apk` 4 587 543 o + `.sha256`, `apk_published: true`, SHA-256 `342aa2f3795ce4c0da1a6a8e747264f0bf6adfb4ef402269490269df1dcd8097`, identique au digest GitHub `sha256:342aa2f3…` et au fichier `.sha256` servi en HTTP 200).
  - **Lien direct EVALORA (recommandé, sans compte GitHub)** : `https://evalora-edu.online/api/lockdown/android/download` → HTTP 200 (`id=461`), `application/vnd.android.package-archive`, `attachment; filename="EVALORA-Lockdown-1.0.1.apk"`, `X-EVALORA-APK-SHA256: 342aa2f3795ce4c0da1a6a8e747264f0bf6adfb4ef402269490269df1dcd8097`, `X-EVALORA-LOCKDOWN-VERSION: 1.0.1`.
  - **Lien public GitHub** : `https://github.com/fideliashadyy17-gif/EVALORA/releases/download/v1.0.1/EVALORA-Lockdown-1.0.1.apk` → release publique sans authentification.
  - Bouton « Télécharger l'APK » de `/download/secure-browser` : HTTP 200 (`id=462`), câblé sur `/api/lockdown/android/download`.
  - `v1.0.0` reste publiée comme historique (se fermait au démarrage) ; **les utilisateurs doivent installer `1.0.1`**, qui remplace `1.0.0` et `1.1.3` sans perte d'identité (`versionCode=100001`).
  - Bouton « Télécharger l'APK » de `/download/secure-browser` : vérifié dans le bundle déployé, pointe sur `/api/lockdown/android/download` avec l'attribut `download`.

---

## 5. Secrets GitHub à ajouter (clic par clic, résumé)

Détail complet et commandes `keytool` : **`docs/android-signing-guide.md`**.

1. Créer **une seule fois** la clé : `keytool -genkeypair -keystore evalora-release.jks -alias evalora-lockdown -keyalg RSA -keysize 4096 -validity 10000 ...` puis `base64 -w 0 evalora-release.jks > evalora-release.jks.b64`.
2. **Sauvegarder** le fichier `.jks` + les 2 mots de passe + l'alias sur deux supports hors ligne chiffrés (si la clé est perdue, aucune mise à jour ne pourra remplacer l'APK installée).
3. GitHub → dépôt **EVALORA** → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, 4 fois :
   - `ANDROID_KEYSTORE_BASE64` = contenu du `.b64`
   - `ANDROID_KEYSTORE_PASSWORD` = mot de passe du magasin
   - `ANDROID_KEY_ALIAS` = `evalora-lockdown`
   - `ANDROID_KEY_PASSWORD` = mot de passe de la clé
4. Onglet **Actions** → **EVALORA Android Lockdown APK** → **Run workflow** → `publish = true`, `release_tag = v1.0.1`.
5. Vérifier `apksigner verify` et comparer `sha256sum EVALORA-Lockdown-1.0.1.apk` avec le fichier `.sha256` publié dans **Releases**.

---

## 6. Tests à faire sur de vraies tablettes (avant une session réelle)

| # | Test | Résultat attendu |
| --- | --- | --- |
| 1 | Ouvrir le lien d'examen sur une tablette Android avec l'APK déjà installée | L'application s'ouvre directement sur l'examen, sans écran bloquant |
| 2 | Ouvrir le même lien sans l'APK | Page propose uniquement l'APK EVALORA (`1.0.1`) + guide illustré ; pas de Play Store |
| 3 | Ouvrir le lien sur iPad | Message « iPad / iPadOS non pris en charge » |
| 4 | Ouvrir le lien sur Windows | Page propose l'exécutable `1.1.3`, comportement inchangé |
| 5 | Geste à 3 doigts / bouton Accueil / notifications pendant l'examen | Retour automatique sur l'examen, **examen non bloqué, non soumis**, événement de revue enregistré |
| 6 | Tenter une capture d'écran et afficher Vue d'ensemble | Capture bloquée / aperçu noir (`FLAG_SECURE`) |
| 7 | Couper le Wi-Fi, répondre à 3 questions, rétablir le Wi-Fi | Réponses conservées puis synchronisées, compte à rebours resynchronisé sans soumission |
| 8 | Éteindre la tablette (batterie vide) puis redémarrer | Réponses retrouvées, retour sur le même examen |
| 9 | Caméra, micro, calculatrice graphique et image jointe | Tout fonctionne pendant l'épreuve |
| 10 | Soumettre normalement | Soumission acceptée, état cohérent côté organisateur |
| 11 | Sur tablette de l'école en device owner | Impossible de quitter l'application ni de capturer ; `adb shell dpm set-device-owner ...` documenté dans le guide |
| 12 | Mise à jour vers une version supérieure | Notification « Nouvelle version disponible », téléchargement, contrôle SHA-256, installation sans perte d'identité ni de réponses |
