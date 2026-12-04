(() => {
  'use strict';

  document.querySelectorAll('.video-frame[data-video-id]').forEach((frame) => {
    const button = frame.querySelector('.video-launch');
    const id = frame.dataset.videoId;
    if (!button || !/^[A-Za-z0-9_-]{11}$/.test(id)) return;

    button.hidden = false;
    button.addEventListener('click', () => {
      const player = document.createElement('iframe');
      player.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=0&playsinline=1&cc_load_policy=1&rel=0`;
      player.title = frame.dataset.videoTitle;
      player.allow = 'encrypted-media; fullscreen; picture-in-picture';
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      player.allowFullscreen = true;
      player.tabIndex = 0;
      frame.replaceChildren(player);
      player.focus();

      const status = frame.closest('figure').querySelector('.video-status');
      status.textContent = 'YouTube player loaded. Use its play control to start the video, or use the Watch on YouTube link below.';
    }, { once: true });
  });
})();
