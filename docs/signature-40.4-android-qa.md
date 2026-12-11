# Signature 40.5 — semnare și validare Android QA

| Câmp | Valoare |
| --- | --- |
| Ramură | feature/signature-26-qa-followup |
| Pachet QA | ro.autocare.garage.signature263.qa |
| Pachet oficial | ro.autocare.garage |
| versionCode QA | 40005 |
| target SDK | 36 |
| Destinație | https://auto-care-git-feature-signature-26-qa-followup-auto-care4.vercel.app/cont |

## Identitatea certificatului

Buildurile verificate 34.0 (rularea 24) și 40.3 (rularea 42) au arhivat APK-uri nesemnate. Aceste artefacte nu stabilesc identitatea unei chei QA anterioare. Dacă există un APK QA instalat sau distribuit separat, verifică pachetul și certificatul acelui APK cu Android Build Tools, local:

```sh
aapt dump badging /cale/privata/AutoCare-QA-anterior.apk
apksigner verify --print-certs /cale/privata/AutoCare-QA-anterior.apk
keytool -list -v -storetype PKCS12 -alias autocare-qa -keystore /cale/privata/autocare-qa.p12
```

Ultima comandă solicită parola interactiv. Compară amprentele SHA-256 și păstrează certificatul aceluiași pachet. Pachetul QA necesită o cheie dedicată. Verifică separat că certificatul diferă de cel al APK-ului oficial. Dacă cheia QA veche a fost pierdută, actualizarea peste o instalare semnată cu certificatul vechi este incompatibilă. După confirmarea proprietarului, alternativele sunt dezinstalarea exclusiv a pachetului QA după salvarea datelor locale necesare sau o identitate QA nouă pentru instalare paralelă cu vechiul QA. Nu aplica aceste acțiuni APK-ului oficial.

## Configurare de către proprietar

În depozitul GitHub DuduFlavius/AutoCare, deschide Settings → Secrets and variables → Actions.

| Nume | Tip | Conținut |
| --- | --- | --- |
| AUTOCARE_QA_KEYSTORE_BASE64 | Repository secret | Keystore QA PKCS12 cu aliasul autocare-qa, codificat Base64 pe o linie |
| AUTOCARE_QA_KEYSTORE_PASSWORD | Repository secret | Parola existentă pentru keystore și cheie |
| AUTOCARE_QA_CERT_SHA256 | Repository variable | Amprenta certificatului QA, 64 de caractere hexazecimale mici, fără separatori |
| AUTOCARE_FIREBASE_QA_CONFIG_BASE64 | Repository secret | google-services.json dintr-un proiect Firebase separat, cu clientul pentru pachetul QA |

Folosește câmpurile securizate din GitHub. Evită terminalele înregistrate, conversațiile, logurile și fișierele din Git. În Actions, rulează „Android UI preview validation” cu ramura QA. Verifică `build-identity.txt`, `android-qa-sdk.txt` și execută local `apksigner verify --print-certs app-debug.apk` înainte de instalare. Când valorile de semnare lipsesc, artefactul `app-debug-unsigned.apk` este păstrat pentru diagnostic și nu este instalabil.

Firebase Android necesită un proiect separat, clientul pentru pachetul QA și configurarea serverului de trimitere exclusiv în Preview pentru același proiect. Verifică inițializarea tokenului și livrează efectiv notificări de test în prim-plan, fundal și cu aplicația închisă, inclusiv apăsarea notificării.

## Checklist pe telefon

- Instalează pachetul QA alături de pachetul oficial, apoi verifică Preview și actualizarea peste un APK QA anterior cu același certificat.
- Verifică navigația fără înregistrare, înregistrarea fără navigație, funcționarea simultană și finalizarea independentă.
- Verifică pauza, reluarea, recuperarea după închidere, reconectarea și kilometrajul după mai multe deplasări.
- Verifică harta de zi/noapte, MapLibre, fallback 2D, recalcularea și sosirea.
- În trafic, pasagerul verifică GPS, viteza, manevrele, vocea în română, Bluetooth, baterie, ecran blocat și revenirea din fundal.
- Verifică Finder cu rezultate, filtrare, markere, detalii și transfer către navigație.

## Provisionare pentru 40.5

Dacă proprietarul confirmă că nu există o cheie QA recuperabilă, inițializează un certificat nou într-un director privat, în afara depozitului, pe calculatorul proprietarului. Comanda solicită parola interactiv:

```sh
umask 077
keytool -genkeypair -storetype PKCS12 -alias autocare-qa -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=AutoCare Android QA' -keystore /cale/privata/autocare-qa.p12
keytool -list -v -storetype PKCS12 -alias autocare-qa -keystore /cale/privata/autocare-qa.p12
```

Păstrează keystore-ul și parola în depozitul securizat al organizației. Folosește procedura de mai sus pentru configurarea secretelor. Un APK instalat anterior cu alt certificat nu poate fi actualizat direct.

Pentru FCM adaugă `AUTOCARE_FIREBASE_QA_SERVICE_ACCOUNT` (JSON al contului de serviciu din proiectul QA) și `AUTOCARE_FIREBASE_QA_PROJECT_ID` exclusiv în Vercel Preview, cu domeniu limitat la ramura QA. Project ID trebuie să coincidă cu valoarea din `google-services.json`. Preview refuză trimiterea când proiectul este absent sau diferit de cel declarat în credențiale.
