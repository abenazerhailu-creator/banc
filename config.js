// Réglages de BANC. La clé "anon" est publique par conception : la sécurité vient des règles de supabase/schema.sql.
window.BANC_CONFIG = {
  SUPABASE_URL: "https://xajybzprcxxlmyivsyec.supabase.co",       // ex. https://xxxx.supabase.co
  SUPABASE_ANON_KEY: "sb_publishable_jL19BNnQ6PlZA3IxbbxSEA_awNk-Bvc",  // clé "anon public" (jamais la clé service_role)
  PARK: { name: "Parc Tenbosch", center: [50.8200, 4.36472], zoom: 18,
          bbox: [50.8180, 4.3615, 50.8220, 4.3680],   // le parc (chargé en premier)
          area: [50.8110, 4.3500, 50.8290, 4.3790] }, // environ 1 km autour (chargé ensuite)
  NEAR_WRITE_M: 30,  // distance max pour baptiser, écrire, « j'étais là »
  NEAR_READ_M: 60    // distance max pour lire les souvenirs
};
