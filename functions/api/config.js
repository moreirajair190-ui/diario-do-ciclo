import { json } from '../../lib/auth.js';
// Diz ao app quais logins estão ligados (cada um só aparece se estiver configurado no servidor).
export const onRequestGet = ({ env }) => json({
  googleClientId: env.GOOGLE_CLIENT_ID || null,
  googleIosClientId: env.GOOGLE_IOS_CLIENT_ID || null,
  apple: !!env.APPLE_CLIENT_ID,
  appleNative: !!env.APPLE_BUNDLE_ID,
});
