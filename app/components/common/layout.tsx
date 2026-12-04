import React from "react";
import Footer from "./footer";
import Topbar from "./topbar";

// 简单的辅助函数用于合并类名，实际项目中推荐安装 'clsx' 或 'tailwind-merge'
const cn = (...classes: (string | undefined | false | null)[]) => classes.filter(Boolean).join(' ');

type Props = React.HTMLProps<HTMLDivElement> & {
  hidesearch?: boolean;
  hideFooter?: boolean;
  hidePlaceholder?: boolean;
  topBarClassName?: string;
};

const LayoutContainer: React.FC<Props> = ({
  children,
  hidesearch = false,
  hideFooter = false,
  hidePlaceholder = false,
  topBarClassName,
  className,
  ...otherProps
}) => {
  return (
    <>
      <Topbar hideSearch={hidesearch} placeHolder={!hidePlaceholder} className={topBarClassName} />
      <main className={className} {...otherProps}>
        {children}
      </main>
      {!hideFooter && <Footer />}
    </>
  );
};

export default LayoutContainer;

/**
 * 单栏居中布局
 * 
 * 转换逻辑 (Mobile First):
 * 1. 默认 (<580px): w-full max-w-full (padding 保持)
 * 2. >580px: max-w-[580px]
 * 3. >780px: w-[700px] (取消 max-w限制)
 * 4. >1080px: w-[800px]
 */
export const OneColLayout: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => {
  return (
    <div
      className={cn(
        "mx-auto px-5 pb-12",
        "w-full max-w-full", // Mobile (<580px)
        "min-[580px]:max-w-145", // Tablet
        "min-[780px]:max-w-none min-[780px]:w-175", // Laptop
        "min-[1080px]:w-200", // Desktop
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};
