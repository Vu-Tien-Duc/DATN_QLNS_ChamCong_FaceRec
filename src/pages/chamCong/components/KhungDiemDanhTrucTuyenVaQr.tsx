import React from 'react';
import { AttendancePunchResult } from '../../../services/chamCong.api';
import { useDiemDanhTrucTuyenVaQr } from '../../../hooks/useDiemDanhTrucTuyenVaQr';
import { KhungDiemDanhGps } from './KhungDiemDanhGps';
import { KhungQrDongKiosk } from './KhungQrDongKiosk';

interface KhungDiemDanhTrucTuyenVaQrProps {
  mode: 'online' | 'qr';
  actionType: 'check_in' | 'check_out';
  allowPersonalCheckIn: boolean;
  allowKioskQrDisplay: boolean;
  embedded?: boolean;
  onChangeActionType: (next: 'check_in' | 'check_out') => void;
  onSuccess: (result: AttendancePunchResult) => void;
}

export const KhungDiemDanhTrucTuyenVaQr: React.FC<KhungDiemDanhTrucTuyenVaQrProps> = ({
  mode,
  actionType,
  allowPersonalCheckIn,
  allowKioskQrDisplay,
  embedded = false,
  onChangeActionType,
  onSuccess,
}) => {
  const {
    authUser,
    now,
    campus,
    campusConfigError,
    coords,
    gpsLoading,
    gpsError,
    gpsPermission,
    shifts,
    selectedShiftId,
    setSelectedShiftId,
    isSubmitting,
    qrSubMode,
    setQrSubMode,
    qrTokenInput,
    setQrTokenInput,
    isQrCamActive,
    qrCamLoading,
    qrVideoRef,
    qrCanvasRef,
    qrFileInputRef,
    dynamicQrData,
    qrCountdown,
    loadingDynamicQr,
    copiedToken,
    isKioskFullscreen,
    setIsKioskFullscreen,
    availableRooms,
    selectedRoom,
    setSelectedRoom,
    distanceMeters,
    isInsideCampus,
    refreshLocation,
    stopQrCamera,
    startQrCamera,
    handleOnlineSubmit,
    submitQrToken,
    loadDynamicQr,
    handleCopyToken,
    handleQrImageUpload,
  } = useDiemDanhTrucTuyenVaQr({
    mode,
    actionType,
    allowPersonalCheckIn,
    allowKioskQrDisplay,
    onSuccess,
  });

  if (mode === 'qr' && !allowPersonalCheckIn && !allowKioskQrDisplay) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
      >
        Bạn không có quyền sử dụng chức năng điểm danh QR.
      </div>
    );
  }

  if (mode === 'online') {
    return (
      <KhungDiemDanhGps
        embedded={embedded}
        actionType={actionType}
        onChangeActionType={onChangeActionType}
        now={now}
        authUser={authUser}
        campus={campus}
        campusConfigError={campusConfigError}
        coords={coords}
        gpsLoading={gpsLoading}
        gpsError={gpsError}
        gpsPermission={gpsPermission}
        distanceMeters={distanceMeters}
        isInsideCampus={isInsideCampus}
        shifts={shifts}
        selectedShiftId={selectedShiftId}
        setSelectedShiftId={setSelectedShiftId}
        isSubmitting={isSubmitting}
        onRefreshLocation={refreshLocation}
        onSubmitOnline={handleOnlineSubmit}
      />
    );
  }

  return (
    <KhungQrDongKiosk
      embedded={embedded}
      allowPersonalCheckIn={allowPersonalCheckIn}
      allowKioskQrDisplay={allowKioskQrDisplay}
      qrSubMode={qrSubMode}
      setQrSubMode={setQrSubMode}
      qrFileInputRef={qrFileInputRef}
      isSubmitting={isSubmitting}
      isQrCamActive={isQrCamActive}
      qrCamLoading={qrCamLoading}
      qrVideoRef={qrVideoRef}
      qrCanvasRef={qrCanvasRef}
      qrTokenInput={qrTokenInput}
      setQrTokenInput={setQrTokenInput}
      selectedRoom={selectedRoom}
      setSelectedRoom={setSelectedRoom}
      availableRooms={availableRooms}
      dynamicQrData={dynamicQrData}
      loadingDynamicQr={loadingDynamicQr}
      qrCountdown={qrCountdown}
      copiedToken={copiedToken}
      isKioskFullscreen={isKioskFullscreen}
      setIsKioskFullscreen={setIsKioskFullscreen}
      onQrImageUpload={handleQrImageUpload}
      onStartQrCamera={startQrCamera}
      onStopQrCamera={stopQrCamera}
      onSubmitQrToken={submitQrToken}
      onReloadDynamicQr={loadDynamicQr}
      onCopyToken={handleCopyToken}
    />
  );
};
