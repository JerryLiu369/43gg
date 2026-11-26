import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { HERO_CLASS_ORDER, HERO_DEFS } from './content.ts';
import { HeroClassIconSvg } from './icons.tsx';

interface HandbookModalProps {
  onClose: () => void;
  onReplayTutorial: () => void;
}

export const HandbookModal: React.FC<HandbookModalProps> = ({
  onClose,
  onReplayTutorial,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog?.open) dialog.close();
      prevFocus?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label="回响圣咏战术总谱"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(92vw,780px)] max-h-[86dvh] rounded-xl bg-[#111726] text-[#F8FAFC] border border-[#334155] p-0 overflow-hidden shadow-2xl backdrop:bg-black/75"
    >
      <div className="flex flex-col max-h-[86dvh]">
        <div className="px-5 py-4 border-b border-[#1E293B] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#F8FAFC]">
              回响圣咏 · 时空团本总谱
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              每轮 16 秒回环都会把你的走位与特技录为真实残影，一人指挥坦、射、奶、法四重奏讨伐首领。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭战术总谱"
            className="w-8 h-8 rounded-lg bg-[#1E293B] hover:bg-[#334155] border border-[#334155] focus:outline-none focus-visible:border-[#F59E0B] flex items-center justify-center text-[#CBD5E1] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs sm:text-sm leading-relaxed">
          {/* Diagram 1: Causal Time-Loop Mechanics */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <article className="rounded-lg bg-[#161F33] border border-[#26334D] p-3.5">
              <svg viewBox="0 0 200 76" className="w-full h-16 mb-2" fill="none" aria-hidden="true">
                <circle cx="52" cy="38" r="20" stroke="#F59E0B" strokeDasharray="4 3" strokeWidth="1.8" />
                <circle cx="148" cy="38" r="20" stroke="#38BDF8" strokeDasharray="4 3" strokeWidth="1.8" />
                <line x1="72" y1="38" x2="128" y2="38" stroke="#FDE047" strokeWidth="2.2" />
                <circle cx="52" cy="38" r="6" fill="#F59E0B" />
                <circle cx="148" cy="38" r="6" fill="#38BDF8" />
                <circle cx="100" cy="38" r="9" fill="#EF4444" stroke="#FDE047" strokeWidth="2" />
              </svg>
              <h3 className="font-bold text-[#FDE68A]">双生共鸣破甲</h3>
              <p className="mt-1 text-xs text-[#CBD5E1]">
                第 1 轨踩住西印、第 2 轨同时踩住东印 0.65 秒，直接震碎首领护甲，使其承受 2.0× 全队伤害！
              </p>
            </article>

            <article className="rounded-lg bg-[#161F33] border border-[#26334D] p-3.5">
              <svg viewBox="0 0 200 76" className="w-full h-16 mb-2" fill="none" aria-hidden="true">
                <circle cx="100" cy="40" r="27" fill="#78350F" fillOpacity="0.35" stroke="#F59E0B" strokeWidth="2" />
                <circle cx="88" cy="42" r="5.5" fill="#F59E0B" />
                <circle cx="112" cy="42" r="5.5" fill="#38BDF8" />
                <circle cx="100" cy="28" r="5.5" fill="#10B981" />
              </svg>
              <h3 className="font-bold text-[#BAE6FD]">圣陨同圈分摊</h3>
              <p className="mt-1 text-xs text-[#CBD5E1]">
                巨型琥珀陨石圈单人硬吃重伤；2–3 个时间线的自己准时进圈即可均摊伤害并缩减全员特技冷却。
              </p>
            </article>

            <article className="rounded-lg bg-[#161F33] border border-[#26334D] p-3.5">
              <svg viewBox="0 0 200 76" className="w-full h-16 mb-2" fill="none" aria-hidden="true">
                <line x1="100" y1="14" x2="100" y2="62" stroke="#F43F5E" strokeWidth="4" strokeLinecap="round" />
                <line x1="34" y1="38" x2="100" y2="38" stroke="#38BDF8" strokeWidth="2.2" />
                <line x1="100" y1="38" x2="168" y2="18" stroke="#FDE047" strokeWidth="2.2" />
                <line x1="100" y1="38" x2="170" y2="38" stroke="#F472B6" strokeWidth="2.2" />
                <line x1="100" y1="38" x2="168" y2="58" stroke="#FDE047" strokeWidth="2.2" />
              </svg>
              <h3 className="font-bold text-[#FDA4AF]">跨轨棱门 & 逆命救赎</h3>
              <p className="mt-1 text-xs text-[#CBD5E1]">
                【星导】棱门可将所有时间线队友的弹道一分为三；【司祭】回春阵更能直接救活过去倒下的自己！
              </p>
            </article>
          </section>

          {/* Four Specialist Classes */}
          <section>
            <h3 className="text-sm font-bold text-[#F8FAFC] mb-2.5">
              四大交响声部专精（集齐登场自动合奏四声部圣咏）
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {HERO_CLASS_ORDER.map((cls) => {
                const def = HERO_DEFS[cls];
                return (
                  <div
                    key={cls}
                    className="rounded-lg bg-[#161F33] border border-[#26334D] p-3 flex items-start gap-3"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#0F172A] border border-[#334155] flex items-center justify-center shrink-0 mt-0.5">
                      <HeroClassIconSvg heroClass={cls} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm" style={{ color: def.accentSoft }}>
                          {def.name}
                        </span>
                        <span className="text-[11px] text-[#94A3B8]">
                          · {def.instrumentLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#E2E8F0]">
                        <span className="font-semibold text-[#FDE68A]">[{def.skillName}]</span>{' '}
                        {def.skillDesc}
                      </p>
                      <p className="mt-1 text-[11px] text-[#94A3B8]">{def.passiveDesc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Controls Quick Reference */}
          <section className="rounded-lg bg-[#0F172A] border border-[#1E293B] p-3.5 text-xs text-[#CBD5E1] flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-semibold text-[#F8FAFC]">操控速查：</span>
              桌面端 <kbd className="px-1.5 py-0.5 rounded bg-[#1E293B] text-[#F8FAFC]">WASD / 方向键</kbd> 走位（自动锁定普攻），
              <kbd className="px-1.5 py-0.5 rounded bg-[#1E293B] text-[#F8FAFC]">Space / E / 右键</kbd> 职业特技，
              <kbd className="px-1.5 py-0.5 rounded bg-[#1E293B] text-[#F8FAFC]">R</kbd> 提前回溯叠影，
              <kbd className="px-1.5 py-0.5 rounded bg-[#1E293B] text-[#F8FAFC]">Z</kbd> 撤销重录上一轨；手机端使用双拇指摇杆与特技键。
            </div>
            <button
              type="button"
              onClick={onReplayTutorial}
              className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              重温实战带教
            </button>
          </section>
        </div>
      </div>
    </dialog>
  );
};
