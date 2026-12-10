// Mostra/nascondi pulsante scroll
window.addEventListener('scroll', () => {
  const scrollBtn = document.getElementById('scrollToTop');
  if (!scrollBtn) return;
  if (window.scrollY > 200) {
    scrollBtn.classList.add('visible');
  } else {
    scrollBtn.classList.remove('visible');
  }
});

// Scroll smooth to top
function scrollToTop() {
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
}
