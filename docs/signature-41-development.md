# AutoCare Signature 41 · dezvoltare și validare

## Dezvoltare

1. Rulează `npm test` și `npm run build`. Testele care au nevoie de conturi își creează datele în baza locală de test. Buildul Vercel folosește `npm run build` și păstrează verificarea Stripe existentă pentru Production.
2. Verifică buildul în Vercel Preview. Păstrează Deployment Protection, verificarea adresei de e-mail, secretul de sesiune separat și baza Preview izolată. Buildul nu creează conturi în baza Preview. Dacă o investigație cere în mod explicit vechile conturi temporare, scriptul `npm run qa:seed-preview` rămâne disponibil cu verificările existente de ramură, origine și amprentă a bazei. Nu este necesar pentru build sau pentru validarea automată.
3. Verificarea manuală pe telefon și confirmarea vizuală rămân utile pentru aprobarea lansării. Un APK QA separat nu este o dependență a dezvoltării web.

## Acces cu identitatea AutoCare

Preview acceptă deja autentificarea normală cu email și parolă pentru utilizatorii existenți în baza sa. Identitatea din Production nu este disponibilă automat în baza izolată. Pentru ca proprietarul să folosească același cont fără încă o înregistrare manuală, soluția propusă este autentificare delegată printr-un furnizor de identitate comun sau printr-un endpoint dedicat de autorizare pe domeniul oficial. Preferă un furnizor OIDC existent. Dacă AutoCare trebuie să opereze propriul emițător, folosește Authorization Code cu PKCE S256, `state`, `nonce` și redirecturi fixe către aliasul Preview.

Utilizatorul se autentifică exclusiv la furnizorul de identitate sau pe domeniul oficial. Preview schimbă pe server un cod de scurtă durată, de unică folosință. După verificarea semnăturii tokenului, emitentului, audienței, expirării, `nonce` și identității stabile (`sub`), Preview creează sau reia automat profilul local și emite propria sesiune. Accesul se limitează la identități aprobate. Rolurile și drepturile de test rămân în Preview. Parolele, cookie-urile, rolurile, abonamentele, documentele și datele vehiculelor din Production rămân în mediul lor. Activarea necesită configurarea emitentului și a clientului Preview, plus teste de expirare, reutilizare, redirect, revocare și izolare. Configurația actuală de autentificare rămâne activă până la o aprobare separată.

## Android oficial

Pornește manual workflow-ul **Native GPS builds** cu `distribution=direct` și `signed_android_release=true` pentru a pregăti APK-ul oficial `ro.autocare.garage`. Jobul folosește cheia existentă din mediul protejat `android-release`. Artefactul se păstrează în Actions după ce certificatul este comparat cu installerul public și cu App Links. Se verifică și identitatea pachetului, versiunea configurată și creșterea codului de versiune. Descărcările publice și manifestul de actualizare rămân la versiunea existentă cât timp `publish_android_update` este `false`.

După aprobarea explicită a lansării, pornește publicarea directă cu `publish_android_update=true`, folosind ramura autorizată. Pentru o distribuție Play, workflow-ul arhivează AAB-ul semnat. Cheile și parolele se păstrează în mediul protejat. Versiunea, artefactul semnat și instalarea peste versiunea publică trebuie verificate înainte de lansare.
