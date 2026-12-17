"use client";
import * as React from "react";
import { motion, HTMLMotionProps, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export interface LoaderGooeyBlobsProps extends Omit<
  HTMLMotionProps<"div">,
  "children"
> {
  size?: number;
  color?: string;
  duration?: number;
}

export function LoaderGooeyBlobs({
  className,
  size = 20,
  color = "currentColor",
  duration = 1.5,
  ...props
}: LoaderGooeyBlobsProps) {
  const filterId = `gooey-${React.useId().replace(/:/g, "")}`;
  const prefersReducedMotion = useReducedMotion();
  const spread = Math.max(6, Math.round(size * 0.75));

  return (
    <motion.div
      role="status"
      aria-label="Loading"
      className={cn("inline-flex items-center justify-center gap-2", className)}
      {...props}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <filter id={filterId}>
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={size <= 10 ? 1.8 : 3}
              result="blur"
            />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
              result="gooey"
            />
            <feBlend in="SourceGraphic" in2="gooey" />
          </filter>
        </defs>
      </svg>
      <div
        style={
          prefersReducedMotion
            ? undefined
            : ({ filter: `url(#${filterId})` } as React.CSSProperties)
        }
        className="flex items-center gap-1"
      >
        {[0, 1, 2].map((index) => (
          <motion.div
            key={index}
            className="rounded-full"
            style={{ width: size, height: size, backgroundColor: color }}
            animate={
              prefersReducedMotion
                ? { opacity: [0.45, 1, 0.45] }
                : {
                    x: [0, spread, 0, -spread, 0],
                    scale: [1, 1.2, 1, 1.2, 1],
                  }
            }
            transition={{
              duration: prefersReducedMotion ? 1.8 : duration,
              ease: "easeInOut",
              repeat: Infinity,
              delay: index * 0.2,
            }}
          />
        ))}
      </div>
    </motion.div>
  );
}

export default LoaderGooeyBlobs;
