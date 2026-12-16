import React from 'react';

export const GLS_LOGO_SRC =
  '/assets/aistudio/Logo_GLS_com_arco_arco-_ris_futurista_1__81374b33.png';

interface GlsBrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
}

export const GlsBrandMark: React.FC<GlsBrandMarkProps> = ({
  size = 'sm',
  showText = true,
  subtitle = 'Gerenciador de Ligas Simplificado',
}) => {
  const imgSize =
    size === 'lg'
      ? 'h-24 w-auto'
      : size === 'md'
      ? 'h-12 w-auto'
      : 'h-10 w-auto';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex items-center justify-center shrink-0">
        <img
          src={GLS_LOGO_SRC}
          alt="GLS"
          className={`${imgSize} object-contain drop-shadow-[0_0_10px_rgba(56,200,232,0.16)] group-hover:drop-shadow-[0_0_14px_rgba(56,200,232,0.3)] transition-all duration-200`}
        />
      </div>

      {showText && (
        <div
          className={`${
            size === 'sm' ? 'hidden lg:block' : 'hidden sm:block'
          } min-w-0 text-left border-l border-[#28313C] pl-2.5`}
        >
          <span className="sr-only">GLS</span>
          {subtitle && (
            <p className="text-[11px] font-medium text-[#8793A1] leading-tight lg:max-w-[130px] xl:max-w-none">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
