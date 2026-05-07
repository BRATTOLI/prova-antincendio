// ============================================================
//  CONFIGURAZIONE FIREBASE — FireGuard 3E
//  Inserisci qui le credenziali del tuo progetto Firebase.
//  Trovi questi valori in:
//  Firebase Console → Il tuo progetto → Impostazioni → App web
// ============================================================

window.FIREBASE_CONFIG = {
  apiKey:            "LA-TUA-API-KEY",
  authDomain:        "il-tuo-progetto.firebaseapp.com",
  projectId:         "il-tuo-progetto",
  storageBucket:     "il-tuo-progetto.appspot.com",
  messagingSenderId: "123456789",
  appId:             "1:123456789:web:abcdef123456"
};

// Nomi delle collezioni Firestore — modificali se hai nomi diversi
window.FIREBASE_COLLECTIONS = {
  clienti:  "clienti",
  presidi:  "presidi",
  registro: "registro",
  ditta:    "ditta"
};
