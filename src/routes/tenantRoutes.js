const express = require('express');
const router = express.Router();
const tenantController = require('../controllers/tenantController');

router.post('/', tenantController.registerTenant);
router.get('/:tenantId/summary', tenantController.getTenantSummary);

module.exports = router;
