// Contract/adapter nhỏ cho Realtime Event Publisher (tách phụ thuộc Socket.IO khỏi nghiệp vụ)
const defaultSocket = require('../config/socket');

const createEventPublisher = (impl = defaultSocket) => ({
  emitNewPunch: (payload) => (typeof impl?.emitNewPunch === 'function' ? impl.emitNewPunch(payload) : false),
  emitAttendanceUpdate: (payload) =>
    typeof impl?.emitAttendanceUpdate === 'function' ? impl.emitAttendanceUpdate(payload) : false,
  emitFraudAlert: (payload) => (typeof impl?.emitFraudAlert === 'function' ? impl.emitFraudAlert(payload) : false),
  emitLeaveRequestUpdate: (payload) =>
    typeof impl?.emitLeaveRequestUpdate === 'function' ? impl.emitLeaveRequestUpdate(payload) : false,
  emitQueueStats: (payload) => (typeof impl?.emitQueueStats === 'function' ? impl.emitQueueStats(payload) : false),
  disconnectUserSockets: (userId, reason = null) =>
    typeof impl?.disconnectUserSockets === 'function' ? impl.disconnectUserSockets(userId, reason) : 0,
});

// Event publisher ghi nhận sự kiện đã phát phục vụ kiểm thử không cần Socket.IO Server
const createRecordingEventPublisher = () => {
  const events = [];
  const push = (channel, payload, ret = true) => {
    events.push({ channel, payload });
    return ret;
  };
  return {
    events,
    emitNewPunch: (payload) => push('attendance:new-punch', payload),
    emitAttendanceUpdate: (payload) => push('attendance:update', payload),
    emitFraudAlert: (payload) => push('security:fraud-alert', payload),
    emitLeaveRequestUpdate: (payload) => push('leave:status-changed', payload),
    emitQueueStats: (payload) => push('queue:stats-update', payload),
    disconnectUserSockets: (userId, reason = null) => {
      events.push({ channel: 'auth:force-logout', payload: { userId, reason } });
      return 1;
    },
  };
};

module.exports = {
  createEventPublisher,
  createRecordingEventPublisher,
};
