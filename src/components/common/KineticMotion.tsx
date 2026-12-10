import React, { useRef } from "react";
import {
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";

export const EDITORIAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface KineticHeadlineProps {
  text: string;
  className?: string;
  style?: React.CSSProperties;
  delay?: number;
}

/**
 * Splits a display headline into words and letters that smoothly converge
 * together into place on mount while preserving word wrapping and screen-reader text.
 */
export const KineticHeadline: React.FC<KineticHeadlineProps> = ({
  text,
  className = "",
  style,
  delay = 0.08,
}) => {
  const words = text.split(" ");
  let globalCharIndex = 0;

  return (
    <h1 aria-label={text} className={className} style={style}>
      {words.map((word, wIdx) => {
        const chars = Array.from(word);
        return (
          <React.Fragment key={`${word}-${wIdx}`}>
            <span className="inline-block whitespace-nowrap" aria-hidden="true">
              {chars.map((char, cIdx) => {
                const idx = globalCharIndex++;
                const isEven = idx % 2 === 0;
                // Letters gently fly in from slightly offset opposing angles and lock together
                const initialX = isEven ? -8 : 8;
                const initialY = idx % 3 === 0 ? 20 : 14;
                return (
                  <motion.span
                    key={`${wIdx}-${cIdx}`}
                    className="inline-block will-change-transform"
                    initial={{
                      opacity: 0,
                      x: initialX,
                      y: initialY,
                      scale: 0.92,
                    }}
                    animate={{
                      opacity: 1,
                      x: 0,
                      y: 0,
                      scale: 1,
                    }}
                    transition={{
                      duration: 0.62,
                      delay: delay + idx * 0.017,
                      ease: EDITORIAL_EASE,
                    }}
                  >
                    {char}
                  </motion.span>
                );
              })}
            </span>
            {wIdx < words.length - 1 ? " " : ""}
          </React.Fragment>
        );
      })}
    </h1>
  );
};

interface KineticSectionTitleProps {
  text: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Word-by-word kinetic convergence for section headings as they scroll into view.
 */
export const KineticSectionTitle: React.FC<KineticSectionTitleProps> = ({
  text,
  className = "",
  style,
}) => {
  const words = text.split(" ");
  return (
    <h2 aria-label={text} className={className} style={style}>
      {words.map((word, idx) => (
        <React.Fragment key={`${word}-${idx}`}>
          <span className="inline-block overflow-hidden align-bottom" aria-hidden="true">
            <motion.span
              className="inline-block will-change-transform"
              initial={{ opacity: 0, y: 22, x: idx % 2 === 0 ? -8 : 8 }}
              whileInView={{ opacity: 1, y: 0, x: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{
                duration: 0.55,
                delay: idx * 0.045,
                ease: EDITORIAL_EASE,
              }}
            >
              {word}
            </motion.span>
          </span>
          {idx < words.length - 1 ? " " : ""}
        </React.Fragment>
      ))}
    </h2>
  );
};

interface ConvergeCardProps {
  children: React.ReactNode;
  index: number;
  columns?: 2 | 3;
  className?: string;
  immediate?: boolean;
}

/**
 * Animates a grid item so outer columns fly inward from opposing directions
 * and center items rise up, making cards and photos visually "come together".
 */
export const ConvergeItem: React.FC<ConvergeCardProps> = ({
  children,
  index,
  columns = 3,
  className = "",
  immediate = false,
}) => {
  const col = index % columns;
  const row = Math.floor(index / columns);

  let initialX = 0;
  let initialY = 34;
  let initialRotate = 0;

  if (columns === 3) {
    if (col === 0) {
      initialX = -42;
      initialY = 18;
      initialRotate = -1.6;
    } else if (col === 2) {
      initialX = 42;
      initialY = 18;
      initialRotate = 1.6;
    } else {
      initialX = 0;
      initialY = 38;
      initialRotate = 0;
    }
  } else {
    initialX = col === 0 ? -34 : 34;
    initialY = 16;
    initialRotate = col === 0 ? -1.2 : 1.2;
  }

  const targetState = { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 };
  const initialState = {
    opacity: 0,
    x: initialX,
    y: initialY,
    rotate: initialRotate,
    scale: 0.95,
  };
  const transition = {
    duration: 0.68,
    delay: row * 0.08 + col * 0.07,
    ease: EDITORIAL_EASE,
  };

  if (immediate) {
    return (
      <motion.div
        className={className}
        initial={initialState}
        animate={targetState}
        transition={transition}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      className={className}
      initial={initialState}
      whileInView={targetState}
      viewport={{ once: true, amount: 0.14 }}
      transition={transition}
    >
      {children}
    </motion.div>
  );
};

interface HeroPhotoStageProps {
  primarySrc: string;
  primaryAlt: string;
  accentTopSrc: string;
  accentBottomSrc: string;
}

/**
 * Interactive 16:9 hero photo stage where flanking gallery frames fly in from
 * opposing diagonal corners to lock neatly behind the primary CeeDee Lamb frame,
 * paired with subtle 3D pointer parallax and a sleek stadium light sheen.
 */
export const HeroPhotoStage: React.FC<HeroPhotoStageProps> = ({
  primarySrc,
  primaryAlt,
  accentTopSrc,
  accentBottomSrc,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const smoothX = useSpring(mouseX, { stiffness: 150, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 150, damping: 24 });

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-3.5, 3.5]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [3.5, -3.5]);
  const accentTopX = useTransform(smoothX, [-0.5, 0.5], [8, -8]);
  const accentTopY = useTransform(smoothY, [-0.5, 0.5], [6, -6]);
  const accentBottomX = useTransform(smoothX, [-0.5, 0.5], [-8, 8]);
  const accentBottomY = useTransform(smoothY, [-0.5, 0.5], [-6, 6]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative py-3 px-2 sm:px-3"
      style={{ perspective: 1100 }}
    >
      {/* Back-top-left frame flying inward */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -top-2 -left-1 w-[56%] aspect-video rounded-[12px] overflow-hidden border border-white/[0.08] bg-[#080F22] shadow-[0_12px_32px_-12px_rgba(3,7,18,0.85)]"
        style={{ x: accentTopX, y: accentTopY }}
        initial={{ opacity: 0, x: -72, y: -44, rotate: -9, scale: 0.88 }}
        animate={{ opacity: 0.45, x: 0, y: 0, rotate: -3, scale: 1 }}
        transition={{ duration: 0.85, delay: 0.16, ease: EDITORIAL_EASE }}
      >
        <img
          src={accentTopSrc}
          alt=""
          className="w-full h-full object-cover object-top saturate-[0.75] brightness-[0.65]"
          referrerPolicy="no-referrer"
        />
      </motion.div>

      {/* Back-bottom-right frame flying inward */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -bottom-2 -right-1 w-[56%] aspect-video rounded-[12px] overflow-hidden border border-white/[0.08] bg-[#080F22] shadow-[0_12px_32px_-12px_rgba(3,7,18,0.85)]"
        style={{ x: accentBottomX, y: accentBottomY }}
        initial={{ opacity: 0, x: 72, y: 44, rotate: 9, scale: 0.88 }}
        animate={{ opacity: 0.45, x: 0, y: 0, rotate: 3, scale: 1 }}
        transition={{ duration: 0.85, delay: 0.24, ease: EDITORIAL_EASE }}
      >
        <img
          src={accentBottomSrc}
          alt=""
          className="w-full h-full object-cover object-top saturate-[0.75] brightness-[0.65]"
          referrerPolicy="no-referrer"
        />
      </motion.div>

      {/* Primary 16:9 Hero Frame settling into center */}
      <motion.div
        className="group relative aspect-video w-full overflow-hidden rounded-[12px] border border-white/[0.14] bg-[#080F22] shadow-[0_24px_64px_-16px_rgba(3,7,18,0.9)]"
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        initial={{ opacity: 0, y: 28, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.78, delay: 0.12, ease: EDITORIAL_EASE }}
      >
        <motion.img
          src={primarySrc}
          alt={primaryAlt}
          className="w-full h-full object-cover object-[center_18%] saturate-[0.92] transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          referrerPolicy="no-referrer"
          initial={{ scale: 1.12 }}
          animate={{ scale: 1 }}
          transition={{ duration: 1.15, delay: 0.12, ease: EDITORIAL_EASE }}
        />

        {/* Subtle diagonal stadium light glint on entrance & hover */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.12] to-transparent -skew-x-12"
          initial={{ x: "-130%" }}
          animate={{ x: "160%" }}
          transition={{ duration: 1.2, delay: 0.55, ease: EDITORIAL_EASE }}
        />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#040711] via-[#040711]/30 to-transparent" />
      </motion.div>
    </div>
  );
};

/**
 * Razor-thin cobalt scroll progress indicator anchored cleanly along the bottom
 * edge of the sticky navbar without adding layout height.
 */
export const ScrollProgressHairline: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#2563EB]"
      style={{ scaleX }}
    />
  );
};
