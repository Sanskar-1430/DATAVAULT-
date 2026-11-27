try {
  const preference = localStorage.getItem('datavault.theme')
  if (preference === 'light' || preference === 'dark') document.documentElement.dataset.theme = preference
} catch {
  // System appearance also works when browser storage is unavailable.
}
