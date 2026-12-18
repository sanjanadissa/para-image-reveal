const DESKTOP_MIN = 1000;
const TILT_MAX = 25;
const DRIFT_MAX = 25;
const SMOOTHING = 0.075;

// Responsive card sizes
const getCardOpen = () => {
  const w = window.innerWidth;
  if (w < 480) {
    return { width: "11rem", height: "8.5rem", borderRadius: "0.4rem" };
  } else if (w < 768) {
    return { width: "14rem", height: "10.5rem", borderRadius: "0.4rem" };
  } else if (w < 1000) {
    return { width: "16rem", height: "12rem", borderRadius: "0.4rem" };
  }
  return { width: "18rem", height: "14rem", borderRadius: "0.4rem" };
};

const CARD_DOT = { width: "0.4em", height: "0.4em", borderRadius: "0.04em" };

const CARD_CENTERED = {
  x: 0,
  y: 0,
  rotateX: 0,
  rotateY: 0,
  xPercent: -50,
  yPercent: -50,
};

const isDesktop = () => window.innerWidth >= DESKTOP_MIN;

// Track all spots for "close others" logic
const allSpots = [];

document.querySelectorAll(".spot").forEach((spot) => {
  const card = spot.querySelector(".spot-card");
  const image = spot.querySelector("img");

  const live = { x: 0, y: 0, tiltX: 0, tiltY: 0 };
  const aim = { x: 0, y: 0, tiltX: 0, tiltY: 0 };

  let isHovering = false;
  let frame = null;

  const startTracking = () => {
    frame = () => {
      live.x += (aim.x - live.x) * SMOOTHING;
      live.y += (aim.y - live.y) * SMOOTHING;

      live.tiltX += (aim.tiltX - live.tiltX) * SMOOTHING;
      live.tiltY += (aim.tiltY - live.tiltY) * SMOOTHING;

      gsap.set(card, {
        x: live.x,
        y: live.y,
        rotateX: live.tiltX,
        rotateY: live.tiltY,
      });

      gsap.set(image, { x: -live.x, y: -live.y });
    };

    gsap.ticker.add(frame);
  };

  const stopTracking = () => {
    if (frame) {
      gsap.ticker.remove(frame);
      frame = null;
    }
  };

  const expandCard = () => {
    isHovering = true;
    spot.classList.add("active");

    Object.assign(live, { x: 0, y: 0, tiltX: 0, tiltY: 0 });
    Object.assign(aim, { x: 0, y: 0, tiltX: 0, tiltY: 0 });

    gsap.set(card, CARD_CENTERED);
    gsap.set(image, { x: 0, y: 0 });

    startTracking();

    gsap.to(card, {
      ...getCardOpen(),
      duration: 0.75,
      ease: "power3.out",
      overwrite: "auto",
    });

    gsap.to(image, {
      opacity: 1,
      duration: 0.5,
      ease: "power2.out",
      overwrite: "auto",
    });
  };

  const shrinkCard = () => {
    isHovering = false;
    aim.tiltX = aim.tiltY = 0;
    spot.classList.remove("active");

    stopTracking();

    gsap.to(card, {
      ...CARD_DOT,
      x: 0,
      y: 0,
      rotateX: 0,
      rotateY: 0,
      duration: 0.5,
      ease: "power3.out",
      overwrite: "auto",
      onComplete: () => {
        if (isHovering) return;

        gsap.set(card, {
          clearProps: "width,height,borderRadius",
          ...CARD_CENTERED,
        });

        gsap.set(image, { x: 0, y: 0 });
      },
    });

    gsap.to(image, {
      opacity: 0,
      duration: 0.25,
      ease: "power2.in",
      overwrite: "auto",
    });
  };

  const aimAtPointer = (clientX, clientY) => {
    if (!isHovering) return;

    const bounds = spot.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;

    let offsetX = clientX - centerX;
    let offsetY = clientY - centerY;

    const distance = Math.hypot(offsetX, offsetY);

    if (distance > DRIFT_MAX) {
      const scale = DRIFT_MAX / distance;
      offsetX *= scale;
      offsetY *= scale;
    }

    aim.x = offsetX;
    aim.y = offsetY;

    const cardBounds = card.getBoundingClientRect();
    const ratioX = (clientX - centerX) / (cardBounds.width / 2);
    const ratioY = (clientY - centerY) / (cardBounds.height / 2);

    const clamp = (value) => Math.max(-1, Math.min(1, value));

    aim.tiltY = clamp(ratioX) * -TILT_MAX;
    aim.tiltX = clamp(ratioY) * TILT_MAX;
  };

  // ─── Desktop: mouse events ───
  spot.addEventListener("mouseenter", () => {
    if (!isDesktop()) return;
    expandCard();
  });

  spot.addEventListener("mousemove", (event) => {
    if (!isDesktop()) return;
    aimAtPointer(event.clientX, event.clientY);
  });

  spot.addEventListener("mouseleave", () => {
    if (!isDesktop()) return;
    shrinkCard();
  });

  // ─── Mobile: touch events ───
  spot.addEventListener("touchstart", (event) => {
    if (isDesktop()) return;
    event.stopPropagation();

    // Close any other open spots first
    allSpots.forEach((s) => {
      if (s.shrink !== shrinkCard && s.isOpen()) {
        s.shrink();
      }
    });

    if (isHovering) {
      // Tapping an already open card — do nothing (let touchmove handle tilt)
      return;
    }

    expandCard();
  }, { passive: true });

  spot.addEventListener("touchmove", (event) => {
    if (isDesktop() || !isHovering) return;
    const touch = event.touches[0];
    aimAtPointer(touch.clientX, touch.clientY);
  }, { passive: true });

  // Store reference for closing from outside
  allSpots.push({
    element: spot,
    shrink: shrinkCard,
    isOpen: () => isHovering,
  });
});

// ─── Tap outside to close on mobile ───
document.addEventListener("touchstart", (event) => {
  if (isDesktop()) return;

  // Check if the tap is inside any spot
  const tappedInsideSpot = allSpots.some((s) =>
    s.element.contains(event.target)
  );

  if (!tappedInsideSpot) {
    allSpots.forEach((s) => {
      if (s.isOpen()) {
        s.shrink();
      }
    });
  }
}, { passive: true });

// Also handle click outside for desktop/hybrid devices
document.addEventListener("click", (event) => {
  if (isDesktop()) return;

  const clickedInsideSpot = allSpots.some((s) =>
    s.element.contains(event.target)
  );

  if (!clickedInsideSpot) {
    allSpots.forEach((s) => {
      if (s.isOpen()) {
        s.shrink();
      }
    });
  }
});