import React, { useState, useRef, useMemo } from 'react';
import toast from 'react-hot-toast';
import {
  FileSpreadsheet,
  Upload,
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { Portal } from '@/components/chung/CongDichChuyen';
import { Button } from '@/components/chung/NutBam';
import { userApi } from '@/services/nguoiDung.api';
import type {
  DepartmentItem,
  ImportUsersExcelRowError,
  UserProfile,
} from '@/types/index';
import {
  ParsedExcelRow,
  stripVietnamese,
  revalidateExcelUserRows,
  downloadImportUsersTemplate,
  parseImportUsersExcelFile,
} from './nhapExcelNhanSu.helpers';

interface ModalNhapExcelNhanSuProps {
  isOpen: boolean;
  onClose: () => void;
  departments: DepartmentItem[];
  existingUsers: UserProfile[];
  currentUserRole: string;
  onSuccess: () => Promise<void> | void;
}

export const ModalNhapExcelNhanSu: React.FC<ModalNhapExcelNhanSuProps> = ({
  isOpen,
  onClose,
  departments,
  existingUsers,
  currentUserRole,
  onSuccess,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [defaultPassword, setDefaultPassword] = useState('123456');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedExcelRow[]>([]);
  const [serverErrors, setServerErrors] = useState<ImportUsersExcelRowError[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const deptLookup = useMemo(() => {
    const byId = new Map<string, DepartmentItem>();
    const byNormName = new Map<string, DepartmentItem>();
    const byNormCode = new Map<string, DepartmentItem>();

    departments.forEach((d) => {
      byId.set(String(d.id).toLowerCase(), d);
      if (d.ten_phong_ban) byNormName.set(stripVietnamese(d.ten_phong_ban), d);
      if (d.ma_phong_ban) byNormCode.set(stripVietnamese(d.ma_phong_ban), d);
    });
    return { byId, byNormName, byNormCode };
  }, [departments]);

  const existingEmailSet = useMemo(
    () => new Set(existingUsers.map((u) => String(u.email || '').trim().toLowerCase())),
    [existingUsers]
  );

  const existingCodeSet = useMemo(
    () => new Set(existingUsers.map((u) => String(u.ma_can_bo || '').trim().toUpperCase())),
    [existingUsers]
  );

  if (!isOpen) return null;

  const resolveDepartment = (rawDept: string): DepartmentItem | null => {
    const trimmed = String(rawDept || '').trim();
    if (!trimmed) return null;
    const norm = stripVietnamese(trimmed);
    return (
      deptLookup.byId.get(trimmed.toLowerCase()) ||
      deptLookup.byNormCode.get(norm) ||
      deptLookup.byNormName.get(norm) ||
      null
    );
  };

  const runRevalidation = (draftRows: ParsedExcelRow[], fallbackPwd: string) =>
    revalidateExcelUserRows({
      draftRows,
      fallbackPwd,
      departments,
      existingEmailSet,
      existingCodeSet,
      currentUserRole,
    });

  const handleFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setServerErrors([]);
    try {
      const draftRows = await parseImportUsersExcelFile({ file, resolveDepartment });
      if (!draftRows) return;

      const validated = runRevalidation(draftRows, defaultPassword).map((row, i) => ({
        ...row,
        errors: [...draftRows[i].errors, ...row.errors],
      }));

      setSelectedFileName(file.name);
      setParsedRows(validated);
      toast.success(`Đã đọc ${validated.length} dòng từ file ${file.name}.`);
    } catch (error) {
      console.error('Lỗi đọc file Excel:', error);
      toast.error('Không thể đọc file Excel. Vui lòng kiểm tra đúng định dạng .xlsx/.xls/.csv.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDefaultPasswordChange = (nextPwd: string) => {
    setDefaultPassword(nextPwd);
    if (parsedRows.length > 0) {
      setParsedRows((prev) => runRevalidation(prev, nextPwd));
    }
  };

  const handleRemoveRow = (rowNumber: number) => {
    setServerErrors([]);
    setParsedRows((prev) =>
      runRevalidation(
        prev.filter((r) => r.rowNumber !== rowNumber),
        defaultPassword
      )
    );
  };

  const handleResetModal = () => {
    setSelectedFileName('');
    setParsedRows([]);
    setServerErrors([]);
  };

  const validCount = parsedRows.filter((r) => r.errors.length === 0).length;
  const invalidCount = parsedRows.length - validCount;
  const canSubmit = parsedRows.length > 0 && invalidCount === 0 && !submitting;

  const handleImportSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setServerErrors([]);
    try {
      const payloads = parsedRows.map((r) => ({
        ...r.payload,
        mat_khau: (r.payload.mat_khau || '').trim() || defaultPassword.trim(),
      }));
      const res = await userApi.importUsersExcel(payloads);
      const createdCount = res.data?.totalCreated ?? payloads.length;
      toast.success(`Đã thêm nhanh ${createdCount} nhân sự từ Excel thành công!`);
      handleResetModal();
      await onSuccess();
      onClose();
    } catch (error: any) {
      const rawErrors = error?.response?.data?.errors;
      const errList: ImportUsersExcelRowError[] = Array.isArray(rawErrors) ? rawErrors : [];
      if (errList.length > 0) {
        setServerErrors(errList);
      }
      toast.error(error?.response?.data?.message || 'Nhập danh sách nhân sự từ Excel thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Thêm Nhanh Nhân Sự Từ Excel
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tải file mẫu chuẩn (.xlsx), kiểm tra trước từng dòng và nhập đồng loạt vào hệ thống.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto space-y-5 flex-1 min-h-0">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Bước 1 • File mẫu chuẩn
                  </span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    File mẫu đi kèm sẵn sheet hướng dẫn và toàn bộ tên đơn vị hiện có trên hệ thống.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadImportUsersTemplate(departments)}
                  leftIcon={<Download className="w-4 h-4 text-emerald-600" />}
                >
                  Tải file mẫu (.xlsx)
                </Button>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                    Bước 2 • Mật khẩu khởi tạo
                  </span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Áp dụng cho các dòng để trống cột mật khẩu (tối thiểu 6 ký tự).
                  </p>
                </div>
                <input
                  type="text"
                  value={defaultPassword}
                  onChange={(e) => handleDefaultPasswordChange(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự..."
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              <div className="p-4 rounded-xl border-2 border-dashed border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/40 dark:bg-emerald-950/20 flex flex-col justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Bước 3 • Tải lên danh sách
                  </span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate">
                    {selectedFileName ? `Đã chọn: ${selectedFileName}` : 'Hỗ trợ .xlsx, .xls, .csv (tối đa 200 dòng)'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => handleFileSelected(e.target.files?.[0])}
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    leftIcon={<Upload className="w-4 h-4" />}
                  >
                    {parsedRows.length > 0 ? 'Chọn file khác' : 'Chọn file Excel'}
                  </Button>
                  {parsedRows.length > 0 && (
                    <button
                      type="button"
                      onClick={handleResetModal}
                      title="Xóa danh sách xem trước"
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {serverErrors.length > 0 && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Hệ thống từ chối nhập do phát hiện dữ liệu chưa hợp lệ:</span>
                </div>
                <ul className="list-disc pl-5 text-xs text-rose-700 dark:text-rose-300 space-y-0.5 max-h-28 overflow-y-auto">
                  {serverErrors.map((err, i) => (
                    <li key={i}>
                      Dòng #{err.rowNumber} ({err.ma_can_bo || err.email || 'N/A'}): {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {parsedRows.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold">
                      Tổng: {parsedRows.length} dòng
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Hợp lệ: {validCount}
                    </span>
                    {invalidCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200 dark:border-rose-800">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Cần sửa / xóa: {invalidCount}
                      </span>
                    )}
                  </div>
                  {invalidCount > 0 && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                      Vui lòng sửa file Excel hoặc bấm biểu tượng thùng rác để bỏ các dòng lỗi trước khi lưu.
                    </p>
                  )}
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="max-h-80 overflow-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px] font-bold">
                        <tr>
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Mã CB</th>
                          <th className="py-2.5 px-3">Họ và tên</th>
                          <th className="py-2.5 px-3">Email</th>
                          <th className="py-2.5 px-3">Vai trò</th>
                          <th className="py-2.5 px-3">Đơn vị</th>
                          <th className="py-2.5 px-3">Trạng thái kiểm tra</th>
                          <th className="py-2.5 px-2 text-center">Xóa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {parsedRows.map((row) => {
                          const hasErr = row.errors.length > 0;
                          return (
                            <tr
                              key={`${row.rowNumber}-${row.excelRowNumber}`}
                              className={
                                hasErr
                                  ? 'bg-rose-50/50 dark:bg-rose-950/15'
                                  : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              }
                            >
                              <td className="py-2.5 px-3 font-mono text-slate-500">
                                {row.rowNumber}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-100">
                                <div className="flex items-center gap-1.5">
                                  <span>{row.previewStaffCode || '--'}</span>
                                  {row.isAutoCode && (
                                    <span className="px-1.5 py-0.5 rounded bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 text-[10px] font-medium">
                                      Tự sinh
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-100">
                                {row.payload.ho_ten || '--'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                                {row.payload.email || '--'}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                {row.payload.vai_tro_chinh || '--'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                                {row.deptDisplay}
                              </td>
                              <td className="py-2.5 px-3">
                                {hasErr ? (
                                  <div className="text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5">
                                    {row.errors.map((errMsg, idx) => (
                                      <div key={idx}>• {errMsg}</div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Hợp lệ
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRow(row.rowNumber)}
                                  title="Loại bỏ dòng này khỏi danh sách nhập"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Cơ chế giao dịch toàn vẹn: chỉ ghi vào CSDL khi tất cả dòng đều hợp lệ.
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
                Đóng
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleImportSubmit}
                disabled={!canSubmit}
                isLoading={submitting}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                {submitting
                  ? 'Đang nhập dữ liệu...'
                  : `Xác nhận nhập ${validCount > 0 ? `${validCount} ` : ''}nhân sự`}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
};
