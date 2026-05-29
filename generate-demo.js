const jwt = require('jsonwebtoken');
const secret = "super_secret_jwt_key_saasdonasi_saas_2026";
const payload = {
  id: '12345678-1234-1234-1234-123456789012',
  email: 'demo@saasdonasi.com',
  role: 'superadmin',
  tenant_id: null
};
const token = jwt.sign(payload, secret, { expiresIn: '7d' });
console.log('Username: demo@saasdonasi.com');
console.log('Password: ' + token);
