# Signature de l'APK EVALORA Lockdown — guide clic par clic

La clé de signature **ne doit jamais être mise dans le code source**, ni dans un commit, ni dans un message, ni dans une variable non secrète. Elle est créée une seule fois par l'équipe EVALORA, sauvegardée hors ligne, puis stockée dans les **secrets GitHub**. GitHub Actions s'en sert pour signer automatiquement chaque APK.

## 1. Créer la clé de signature (une seule fois, sur un ordinateur de confiance)

Ouvrez un terminal et exécutez (remplacez les mots de passe par des mots de passe longs et uniques, à conserver dans votre coffre) :

```bash
keytool -genkeypair -v \
  -keystore evalora-release.jks \
  -alias evalora-lockdown \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass 'MOT_DE_PASSE_STORE' \
  -keypass 'MOT_DE_PASSE_CLE'
```

Répondez aux questions (organisation : `EVALORA`). Notez précisément :
- `evalora-release.jks` : le fichier de clé ;
- l'alias : `evalora-lockdown` ;
- le mot de passe du magasin (`storepass`) ;
- le mot de passe de la clé (`keypass`).

Puis encodez ce fichier en base64 pour GitHub :

```bash
base64 -w 0 evalora-release.jks > evalora-release.jks.b64
```

> Sur macOS : `base64 evalora-release.jks | tr -d '\n' > evalora-release.jks.b64`

## 2. Sauvegarder la clé (très important)

Si cette clé est perdue, **il devient impossible de publier une mise à jour** qui remplace l'APK déjà installée sur les tablettes : Android exige que toutes les versions d'une même application soient signées avec la même clé.

À faire immédiatement :
1. Copier `evalora-release.jks` + les deux mots de passe + l'alias dans un **coffre hors ligne chiffré** (clé USB chiffrée Veracrypt/BitLocker, coffre-fort physique) conservé par la direction EVALORA.
2. Faire **deux copies** dans deux lieux distincts.
3. Ne jamais coller le fichier, le base64 ou les mots de passe dans GitHub, Vercel, Supabase, un ticket ou un chat.
4. Tester une restauration : décodez la copie et vérifiez qu'elle donne le même empreinte :
   ```bash
   keytool -list -v -keystore evalora-release.jks -alias evalora-lockdown
   ```

## 3. Ajouter les 4 secrets dans GitHub (clic par clic)

1. Ouvrez le dépôt : `https://github.com/fideliashadyy17-gif/EVALORA`
2. Cliquez sur l'onglet **Settings** (en haut à droite).
3. Dans le menu de gauche, cliquez sur **Secrets and variables** → **Actions**.
4. Cliquez sur le bouton vert **New repository secret**.
5. Ajoutez **un secret par ligne** (nom exact en majuscules, valeur collée sans guillemets ni espaces supplémentaires) :

| Nom du secret | Valeur à coller |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | contenu entier de `evalora-release.jks.b64` (une seule ligne) |
| `ANDROID_KEYSTORE_PASSWORD` | mot de passe du magasin (`storepass`) |
| `ANDROID_KEY_ALIAS` | `evalora-lockdown` |
| `ANDROID_KEY_PASSWORD` | mot de passe de la clé (`keypass`) |

6. Cliquez sur **Add secret** après chaque secret. Vérifiez que les 4 apparaissent dans la liste **Repository secrets** (GitHub masque leur valeur ; c'est normal).

## 4. Construire et publier l'APK avec GitHub Actions

1. Dans GitHub, cliquez sur l'onglet **Actions**.
2. Cliquez sur **EVALORA Android Lockdown APK** dans la liste des workflows.
3. Cliquez sur **Run workflow** (à droite), choisissez la branche `main` :
   - `publish` : `false` pour seulement compiler et tester ; `true` pour signer et publier la release ;
   - `release_tag` : `v1.0.0` (doit correspondre à `platforms.android.current_version` dans `lockdown/policy.json`).
4. Cliquez sur le bouton vert **Run workflow**.
5. Attendez la fin : les jobs **Build signed APK & unit tests** et **Android emulator acceptance (API 34)** doivent être verts.
6. Les fichiers sont alors disponibles :
   - dans **Releases** : `EVALORA-Lockdown-1.0.0.apk` et `EVALORA-Lockdown-1.0.0.apk.sha256` ;
   - dans l'onglet **Artifacts** du run : l'APK de contrôle.

Publication automatique alternative : pousser le tag `v1.0.0` sur `main` déclenche le même job de publication si les 4 secrets sont présents.

## 5. Vérifier l'authenticité d'une APK avant installation

L'application Android vérifie l'empreinte SHA-256 avant d'installer une mise à jour. Un administrateur peut aussi la vérifier à la main :

```bash
sha256sum EVALORA-Lockdown-1.0.0.apk
cat EVALORA-Lockdown-1.0.0.apk.sha256
```

Les deux empreintes doivent être identiques. Vérifier aussi la signature APK :

```bash
apksigner verify --print-certs EVALORA-Lockdown-1.0.0.apk
```

## 6. En cas d'erreur

- `Missing GitHub secret ...` : une des 4 lignes du §3 n'est pas renseignée ; ajoutez-la puis relancez le workflow.
- `release_tag must be v...` : le tag saisi ne correspond pas à la version de `lockdown/policy.json`.
- `Stored Ed25519 identity could not be unwrapped` sur une tablette : l'identité locale protégée par Android Keystore ne peut pas être relue (par exemple après réinitialisation de l'appareil) ; réinitialiser l'application et refaire l'identification avec l'invigilateur.
- L'APK n'apparaît pas sur `/api/lockdown/android/download` : la release `v1.0.0` avec le fichier `.sha256` n'est pas encore publiée ; le point §4 doit réussir en premier.
