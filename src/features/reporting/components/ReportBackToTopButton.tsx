import * as React from "react";
import { IconButton } from "@fluentui/react";
import { useIsMobile } from "@core/hooks";
import styles from "../styles/ReportBackToTopButton.module.scss";

export const ReportBackToTopButton: React.FC = () => {
  const isMobile = useIsMobile(768);
  const [isVisible, setIsVisible] = React.useState(false);

  const scrollContainerRef = React.useRef<HTMLElement | Window | null>(null);

  React.useEffect(() => {
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | Document | Window;
      
      let currentScroll = 0;
      let isMainScroll = false;
      
      if (target === document || target === window) {
        currentScroll = window.scrollY || document.documentElement.scrollTop;
        scrollContainerRef.current = window;
        isMainScroll = true;
      } else {
        const el = target as HTMLElement;
        // Bỏ qua các thẻ cuộn nhỏ (như dropdown, list nhỏ). Chỉ lấy thẻ cuộn chiếm phần lớn màn hình
        if (el.clientHeight > window.innerHeight * 0.5) {
          currentScroll = el.scrollTop;
          scrollContainerRef.current = el;
          isMainScroll = true;
        }
      }

      if (isMainScroll) {
        setIsVisible(currentScroll > 300);
      }
    };

    // Sử dụng capture: true để bắt mọi sự kiện cuộn từ bất kỳ thẻ con nào
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    
    return () => {
      window.removeEventListener("scroll", handleScroll, { capture: true } as any);
    };
  }, []);

  const scrollToTop = () => {
    const container = scrollContainerRef.current || window;
    const isWin = container === window;
    const startY = isWin ? window.scrollY || document.documentElement.scrollTop : (container as HTMLElement).scrollTop;
    
    if (startY <= 0) return;

    const duration = 400; // ms
    const startTime = performance.now();

    const easeOutQuart = (t: number) => 1 - (--t) * t * t * t;

    const animateScroll = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easeProgress = easeOutQuart(progress);

      const nextY = startY * (1 - easeProgress);

      if (isWin) {
        window.scrollTo(0, nextY);
      } else {
        (container as HTMLElement).scrollTop = nextY;
      }

      if (progress < 1) {
        requestAnimationFrame(animateScroll);
      }
    };

    requestAnimationFrame(animateScroll);
  };

  return (
    <IconButton
      iconProps={{ iconName: "Up" }}
      title="Về đầu trang"
      ariaLabel="Về đầu trang"
      onClick={scrollToTop}
      className={`${styles.backToTopButton} ${isVisible ? styles.visible : ""}`}
      styles={{ root: { bottom: isMobile ? 88 : 32, right: isMobile ? 16 : 32 } }}
    />
  );
};

export default ReportBackToTopButton;
