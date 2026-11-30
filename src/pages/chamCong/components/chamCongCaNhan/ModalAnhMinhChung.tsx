import React from 'react';
import { X } from 'lucide-react';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { AnhBaoMat } from '../../../../components/chung/AnhBaoMat';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalAnhMinhChungProps {
  previewImage: string | null;
  onClose: () => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalAnhMinhChung: React.FC<ModalAnhMinhChungProps> = ({
  previewImage,
  onClose,
}) => {
  if (!previewImage) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200"
        onClick={onClose}
      >
        <div
          className="relative max-w-3xl max-h-[90vh] bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-700"
          onClick={(e) => e.stopPropagation()}
        >
          <AnhBaoMat
            src={previewImage}
            alt="Preview"
            className="max-w-full max-h-[80vh] object-contain"
          />
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-900/80 text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
    </Portal>
  );
};
