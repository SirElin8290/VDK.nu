const dates = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Stockholm',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric'
}).formatToParts(new Date());
const month = Number(dates.find(part => part.type === 'month').value);
const day = Number(dates.find(part => part.type === 'day').value);
const year = Number(dates.find(part => part.type === 'year').value);

if ((month === 12 && day >= 30) || (month === 1 && day <= 6)) {
  const header = document.querySelector('.site-header');
  if (header) {
    const nextYear = month === 12 ? year + 1 : year;
    const banner = document.createElement('aside');
    banner.className = 'new-year-banner';
    banner.innerHTML = `
      <span class="new-year-firework new-year-firework-left" aria-hidden="true"></span>
      <span class="new-year-firework new-year-firework-right" aria-hidden="true"></span>
      <div class="new-year-greeting">
        <p>Värmlands Domarkollektiv önskar</p>
        <strong>Gott nytt år!</strong>
      </div>
      <span class="new-year-year" aria-hidden="true">${nextYear}</span>`;
    header.after(banner);
  }
}
