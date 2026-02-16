const tenantStore = require('../store/tenantStore');

function tenantAuth(req, res, next) {
  const tenantId = req.headers['x-tenant-id'];

  if (!tenantId) {
    return res.status(401).json({ error: 'Missing x-tenant-id header. Authentication required.' });
  }

  const trimmedId = tenantId.trim();

  if (!trimmedId) {
    return res.status(401).json({ error: 'Empty x-tenant-id header. Authentication required.' });
  }

  const tenant = tenantStore.findById(trimmedId);

  if (!tenant) {
    return res.status(403).json({ error: `Tenant '${trimmedId}' not found or not authorized.` });
  }

  req.tenantId = trimmedId;
  req.tenant = tenant;
  next();
}

module.exports = tenantAuth;
