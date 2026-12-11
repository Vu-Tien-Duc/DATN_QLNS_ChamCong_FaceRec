import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { congKhaiApi, type GiangVienCongKhai } from '@/services/congKhai.api';
import { getAvatarTheme, getCleanInitials } from '@/utils/anhDaiDien';

const ROLE_LABELS: Record<string, string> = {
  truong_khoa: 'Trưởng Khoa',
  pho_khoa: 'Phó Trưởng Khoa',
  truong_bo_mon: 'Trưởng Bộ môn',
  pho_bo_mon: 'Phó Trưởng Bộ môn',
  giang_vien: 'Giảng viên',
};

const formatAcademicTitle = (hocHam?: string, hocVi?: string): string => {
  const rank = String(hocHam || '').toLowerCase();
  const deg = String(hocVi || '').toLowerCase();

  const parts: string[] = [];
  if (rank === 'gs' || rank === 'giao_su') parts.push('GS.');
  else if (rank === 'pgs' || rank === 'pho_giao_su') parts.push('PGS.');

  if (deg === 'tien_si' || deg === 'ts') parts.push('TS.');
  else if (deg === 'thac_si' || deg === 'ths') parts.push('ThS.');

  return parts.join('');
};

const formatDegreeText = (hocHam?: string, hocVi?: string): string => {
  const rank = String(hocHam || '').toLowerCase();
  const deg = String(hocVi || '').toLowerCase();
  const parts: string[] = [];
  if (rank === 'gs' || rank === 'giao_su') parts.push('Giáo sư');
  else if (rank === 'pgs' || rank === 'pho_giao_su') parts.push('Phó Giáo sư');

  if (deg === 'tien_si' || deg === 'ts') parts.push('Tiến sĩ');
  else if (deg === 'thac_si' || deg === 'ths') parts.push('Thạc sĩ');
  else if (deg === 'cu_nhan' || deg === 'dai_hoc') parts.push('Cử nhân');

  return parts.join(', ') || 'Giảng viên Đại học';
};

const buildEditorialBio = (gv: GiangVienCongKhai): string => {
  const roleLabel = ROLE_LABELS[gv.vai_tro_chinh] || 'Giảng viên';
  const degreeText = formatDegreeText(gv.hoc_ham, gv.hoc_vi);
  const expText =
    gv.tham_nien_nam > 0
      ? ` Với hơn ${gv.tham_nien_nam} năm kinh nghiệm giảng dạy và nghiên cứu,`
      : ' Trong môi trường đào tạo đại học ứng dụng gắn kết doanh nghiệp,';

  return `Hiện đang đảm nhiệm vị trí ${gv.chuc_vu || roleLabel} tại ${gv.don_vi_ten} (trình độ ${degreeText}).${expText} thầy/cô luôn đồng hành cùng sinh viên Trường Đại học Nguyễn Trãi phát triển chuyên môn vững vàng, rèn luyện kỹ năng thực tiễn và tự tin hội nhập nghề nghiệp quốc tế.${
    gv.email ? ` Liên hệ: ${gv.email}.` : ''
  }`;
};

const LecturerAvatarHalo: React.FC<{ lecturer: GiangVienCongKhai }> = ({ lecturer }) => {
  const [imgError, setImgError] = useState(false);
  const initials = getCleanInitials(lecturer.ho_ten);
  const theme = getAvatarTheme(lecturer.ma_can_bo || lecturer.id || lecturer.ho_ten);

  useEffect(() => {
    setImgError(false);
  }, [lecturer.anh_dai_dien]);

  return (
    <div className="rounded-full bg-white shadow-[0_8px_24px_rgba(13,46,92,0.08)] p-2.5 shrink-0">
      {lecturer.anh_dai_dien && !imgError ? (
        <img
          src={lecturer.anh_dai_dien}
          alt={lecturer.ho_ten}
          draggable={false}
          onError={() => setImgError(true)}
          className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover bg-slate-100 block select-none"
        />
      ) : (
        <div
          className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-gradient-to-br ${theme.gradient} text-white font-extrabold text-2xl sm:text-3xl flex items-center justify-center select-none`}
          aria-label={lecturer.ho_ten}
        >
          {initials}
        </div>
      )}
    </div>
  );
};

export const MucDoiNguGiangVienNtu: React.FC = () => {
  const [lecturers, setLecturers] = useState<GiangVienCongKhai[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Vị trí hiện tại trên dải 3 bản sao (GPU translate3d, 0 layout reflow)
  const [trackIndex, setTrackIndex] = useState(0);
  const [animateTrack, setAnimateTrack] = useState(true);
  const [dragDeltaX, setDragDeltaX] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(1120);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const isPausedRef = useRef(false);
  const dragStartRef = useRef<{ x: number; moved: boolean } | null>(null);

  const total = lecturers.length;
  const shouldLoop = total >= 2;

  const loopedItems = useMemo(
    () => (shouldLoop ? [...lecturers, ...lecturers, ...lecturers] : lecturers),
    [lecturers, shouldLoop]
  );

  // Đo kích thước khung hiển thị để tính đúng 3 thẻ trên desktop / 1 thẻ trên mobile
  useEffect(() => {
    const updateWidth = () => {
      if (viewportRef.current) {
        setViewportWidth(viewportRef.current.clientWidth);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [loading]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    congKhaiApi
      .getDanhSachGiangVien()
      .then((res) => {
        if (!active) return;
        const list = res.danh_sach_giang_vien || [];
        setLecturers(list);
        setAnimateTrack(false);
        setTrackIndex(list.length >= 2 ? list.length + (list.length >= 3 ? 1 : 0) : 0);
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => setAnimateTrack(true));
        });
      })
      .catch(() => {
        if (!active) return;
        setError('Không thể tải danh sách đội ngũ giảng viên từ máy chủ.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Tự động trượt mượt sang phải mỗi 4 giây (tạm dừng khi tab ẩn, rê chuột, chạm hoặc kéo)
  useEffect(() => {
    if (loading || !shouldLoop) return;
    const timer = window.setInterval(() => {
      if (document.hidden || isPausedRef.current || dragStartRef.current) return;
      setAnimateTrack(true);
      setTrackIndex((prev) => {
        if (prev >= total * 2) return total + (prev % total) + 1;
        return prev + 1;
      });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [loading, shouldLoop, total]);

  // Vòng lặp vô tận không giật: chỉ xử lý đúng transition transform của chính track (bỏ qua event bubble từ thẻ con)
  const handleTrackTransitionEnd = useCallback(
    (e: React.TransitionEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget || e.propertyName !== 'transform') return;
      if (!shouldLoop || total === 0) return;
      if (trackIndex >= total * 2) {
        setAnimateTrack(false);
        setTrackIndex(total + (trackIndex % total));
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => setAnimateTrack(true));
        });
      } else if (trackIndex < total) {
        setAnimateTrack(false);
        setTrackIndex(total + (((trackIndex % total) + total) % total));
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => setAnimateTrack(true));
        });
      }
    },
    [shouldLoop, total, trackIndex]
  );

  // Bảo vệ chỉ số luôn nằm trong dải hợp lệ, tuyệt đối không bao giờ trượt mất thẻ khỏi màn hình
  const safeTrackIndex =
    loopedItems.length > 0
      ? Math.max(0, Math.min(loopedItems.length - 1, trackIndex))
      : 0;

  // Tính kích thước thẻ & bước trượt chuẩn xác giống Phenikaa (3 thẻ cân đối trên desktop, 1 thẻ gọn trên mobile)
  const isDesktop = viewportWidth >= 1024;
  const isTablet = viewportWidth >= 640 && viewportWidth < 1024;
  const gap = isDesktop ? 28 : 16;
  const cardWidth = isDesktop
    ? Math.floor((viewportWidth - gap * 2 - 32) / 3)
    : isTablet
      ? Math.min(380, Math.floor(viewportWidth * 0.62))
      : Math.max(260, Math.floor(viewportWidth - 36));
  const step = cardWidth + gap;

  // Căn giữa thẻ `safeTrackIndex` vào đúng tâm viewport
  const centerOffset = (viewportWidth - cardWidth) / 2;
  const translateX = centerOffset - safeTrackIndex * step + dragDeltaX;

  const startDrag = (clientX: number) => {
    if (!shouldLoop) return;
    isPausedRef.current = true;
    setAnimateTrack(false);
    dragStartRef.current = { x: clientX, moved: false };
  };

  const moveDrag = (clientX: number) => {
    const drag = dragStartRef.current;
    if (!drag) return;
    const delta = clientX - drag.x;
    if (Math.abs(delta) > 6) drag.moved = true;
    setDragDeltaX(delta);
  };

  const endDrag = (clientX: number) => {
    const drag = dragStartRef.current;
    if (!drag) return;
    const delta = clientX - drag.x;
    dragStartRef.current = null;
    setDragDeltaX(0);
    setAnimateTrack(true);

    if (delta <= -45) {
      setTrackIndex((prev) => prev + 1);
    } else if (delta >= 45) {
      setTrackIndex((prev) => prev - 1);
    }

    window.setTimeout(() => {
      isPausedRef.current = false;
    }, 300);
  };

  const activeRealIndex = total > 0 ? ((safeTrackIndex % total) + total) % total : 0;

  return (
    <section
      id="doi-ngu-giang-vien"
      className="relative py-14 sm:py-20 overflow-hidden bg-gradient-to-b from-[#CBE7F9] via-[#DDF0FC] to-[#EAF5FD]"
      onMouseEnter={() => {
        isPausedRef.current = true;
      }}
      onMouseLeave={() => {
        if (dragStartRef.current) {
          dragStartRef.current = null;
          setDragDeltaX(0);
          setAnimateTrack(true);
        }
        isPausedRef.current = false;
      }}
    >
      <div className="relative max-w-6xl mx-auto px-2 sm:px-4">
        {/* Tiêu đề & gạch mảnh xanh giống mẫu Phenikaa */}
        <div className="flex flex-col items-center text-center mb-8 sm:mb-10 px-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-[#0D2E5C]">
            ĐỘI NGŨ GIẢNG VIÊN NTU
          </h2>
          <div className="w-24 h-[2px] bg-[#29A0E8] mt-3 rounded-full" />
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-[#0D2E5C]">
            <Loader2 className="w-7 h-7 animate-spin" />
            <span className="text-xs font-semibold">Đang tải danh sách giảng viên...</span>
          </div>
        ) : error ? (
          <div className="mx-4 py-10 px-4 rounded-2xl bg-white/90 border border-white text-center text-xs text-slate-600 shadow-md">
            {error}
          </div>
        ) : total === 0 ? (
          <div className="mx-4 py-10 px-4 rounded-2xl bg-white/90 border border-white text-center text-xs text-slate-600 shadow-md">
            Chưa có dữ liệu giảng viên đang giảng dạy.
          </div>
        ) : (
          <>
            {/* Viewport cố định + Track GPU translate3d mượt 60/120fps, không vỡ form */}
            <div
              ref={viewportRef}
              className={`w-full overflow-hidden py-8 select-none touch-pan-y ${
                dragStartRef.current ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              onTouchStart={(e) => startDrag(e.touches[0].clientX)}
              onTouchMove={(e) => moveDrag(e.touches[0].clientX)}
              onTouchEnd={(e) => endDrag(e.changedTouches[0].clientX)}
              onMouseDown={(e) => startDrag(e.clientX)}
              onMouseMove={(e) => moveDrag(e.clientX)}
              onMouseUp={(e) => endDrag(e.clientX)}
            >
              <div
                onTransitionEnd={handleTrackTransitionEnd}
                className="flex items-stretch will-change-transform"
                style={{
                  gap: `${gap}px`,
                  transform: `translate3d(${translateX}px, 0, 0)`,
                  transition: animateTrack
                    ? 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)'
                    : 'none',
                }}
              >
                {loopedItems.map((lecturer, idx) => {
                  const isCenter = idx === safeTrackIndex;
                  const prefix = formatAcademicTitle(lecturer.hoc_ham, lecturer.hoc_vi);
                  const roleLabel = ROLE_LABELS[lecturer.vai_tro_chinh] || 'Giảng viên';

                  return (
                    <article
                      key={`${lecturer.id}-${idx}`}
                      onClick={() => {
                        if (!dragStartRef.current?.moved && !isCenter) {
                          setAnimateTrack(true);
                          setTrackIndex(idx);
                        }
                      }}
                      style={{
                        width: `${cardWidth}px`,
                        transform: isCenter
                          ? 'translate3d(0, -10px, 0) scale(1.04)'
                          : 'translate3d(0, 12px, 0) scale(0.95)',
                        transition: animateTrack
                          ? 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 400ms ease, box-shadow 400ms ease'
                          : 'none',
                      }}
                      className={`shrink-0 min-h-[430px] rounded-3xl px-7 py-9 border border-white/85 flex flex-col items-center gap-4 will-change-transform ${
                        isCenter
                          ? 'bg-white shadow-[0_22px_50px_rgba(13,46,92,0.15)] opacity-100 z-10'
                          : 'bg-white/92 shadow-[0_10px_28px_rgba(13,46,92,0.08)] opacity-85 hover:opacity-100 cursor-pointer'
                      }`}
                    >
                      <LecturerAvatarHalo lecturer={lecturer} />

                      <div className="flex flex-col items-center text-center gap-1 mt-1">
                        <h3 className="text-lg font-extrabold text-[#0D2E5C] leading-snug">
                          {prefix ? `${prefix} ` : ''}
                          {lecturer.ho_ten}
                        </h3>
                        <span className="text-xs text-slate-500 font-medium">
                          {lecturer.chuc_vu || roleLabel}
                        </span>
                        <span className="text-xs text-slate-500">{lecturer.don_vi_ten}</span>
                        <span className="text-xs text-slate-500">Trường Đại học Nguyễn Trãi</span>
                      </div>

                      <div className="w-full border-t border-dashed border-slate-300/90 my-1" />

                      <p className="text-[13px] sm:text-sm text-[#1A1B1F]/90 leading-relaxed text-justify">
                        {buildEditorialBio(lecturer)}
                      </p>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Chấm chỉ báo */}
            {total > 1 && (
              <div className="flex items-center justify-center gap-1.5 mt-2 px-4">
                {lecturers.map((gv, i) => (
                  <button
                    key={gv.id}
                    type="button"
                    onClick={() => {
                      setAnimateTrack(true);
                      setTrackIndex(shouldLoop ? total + i : i);
                    }}
                    aria-label={`Xem ${gv.ho_ten}`}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      i === activeRealIndex
                        ? 'w-7 bg-[#0D2E5C]'
                        : 'w-2 bg-[#0D2E5C]/25 hover:bg-[#0D2E5C]/50'
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
