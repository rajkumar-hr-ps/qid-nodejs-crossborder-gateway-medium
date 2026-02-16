const VALID_STATUSES = ['pending', 'processing', 'settled', 'failed'];

const TRANSITIONS = {
  pending: ['processing'],
  processing: ['settled', 'failed'],
  settled: [],
  failed: ['pending']
};

function isValidStatus(status) {
  return VALID_STATUSES.includes(status);
}

function canTransition(fromStatus, toStatus) {
  if (!isValidStatus(fromStatus) || !isValidStatus(toStatus)) {
    return false;
  }

  const allowedTransitions = TRANSITIONS[fromStatus];
  return allowedTransitions.includes(toStatus);
}

function canRetry(currentStatus) {
  return currentStatus !== 'settled';
}

function getValidTransitions(status) {
  if (!isValidStatus(status)) {
    return [];
  }
  return [...TRANSITIONS[status]];
}

function transition(currentStatus, targetStatus) {
  if (!canTransition(currentStatus, targetStatus)) {
    return {
      success: false,
      error: `Invalid transition from '${currentStatus}' to '${targetStatus}'. Allowed transitions: ${TRANSITIONS[currentStatus] ? TRANSITIONS[currentStatus].join(', ') : 'none'}`
    };
  }

  return {
    success: true,
    previousStatus: currentStatus,
    newStatus: targetStatus
  };
}

function getRetryableStatuses() {
  return ['failed'];
}

module.exports = {
  VALID_STATUSES,
  TRANSITIONS,
  isValidStatus,
  canTransition,
  canRetry,
  getValidTransitions,
  transition,
  getRetryableStatuses
};
