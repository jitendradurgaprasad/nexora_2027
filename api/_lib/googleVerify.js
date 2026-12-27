const { OAuth2Client } = require('google-auth-library');

async function verifyGoogleAuth({ credential, accessToken }, clientId) {
  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID is not configured on the server.');
  }

  if (accessToken) {
    const infoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    const info = await infoRes.json().catch(() => ({}));
    if (!infoRes.ok) {
      throw new Error(info.error_description || 'Invalid Google access token.');
    }
    const tokenAud = info.aud || info.azp || '';
    if (tokenAud !== clientId && info.azp !== clientId) {
      throw new Error('Google token audience mismatch.');
    }

    let email = String(info.email || '').trim().toLowerCase();
    let emailVerified = info.email_verified === true || info.email_verified === 'true';
    let name = '';

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (userRes.ok) {
      const profile = await userRes.json().catch(() => ({}));
      if (!email && profile.email) email = String(profile.email).trim().toLowerCase();
      if (profile.email_verified !== undefined) emailVerified = Boolean(profile.email_verified);
      name = String(profile.name || '');
    }

    if (!email || !emailVerified) {
      throw new Error('Google account email is not verified.');
    }
    return { email, name };
  }

  if (credential) {
    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const payload = ticket.getPayload();
    if (!payload || !payload.email || !payload.email_verified) {
      throw new Error('Google account email is not verified.');
    }
    return {
      email: String(payload.email).trim().toLowerCase(),
      name: String(payload.name || ''),
    };
  }

  throw new Error('Missing Google credential or access token.');
}

module.exports = { verifyGoogleAuth };
