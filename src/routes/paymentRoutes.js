const express = require('express');
const router = express.Router({ mergeParams: true });
const tenantAuth = require('../middleware/tenantAuth');
const paymentController = require('../controllers/paymentController');

router.use(tenantAuth);

router.post('/', paymentController.createPayment);
router.get('/', paymentController.listPayments);
router.get('/:id', paymentController.getPayment);
router.post('/:id/retry', paymentController.retryPayment);

module.exports = router;
