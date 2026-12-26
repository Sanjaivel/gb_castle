const checkin = document.querySelector('#checkin');
const checkout = document.querySelector('#checkout');
const guests = document.querySelector('#guests');
const extraInputs = [...document.querySelectorAll('input[name="extra"]')];
const selectedExtras = () => extraInputs.filter(input => input.checked).map(input => input.value);

function guestDetails() {
  const count = guests.valueAsNumber;
  const valid = guests.validity.valid && Number.isInteger(count) && count >= 1 && count <= 2147483647;
  return {
    count,
    label: valid ? count + (count === 1 ? ' guest' : ' guests') : 'Enter guest count',
    error: valid ? '' : 'Enter a whole number of guests, at least one.'
  };
}
const floorInputs = [...document.querySelectorAll('input[name="floor"]')];
const checkButton = document.querySelector('#check-availability');
const availabilityDialog = document.querySelector('#availability-dialog');
const summaryDates = document.querySelector('#summary-dates');
const summaryGuests = document.querySelector('#summary-guests');
const summarySelection = document.querySelector('#summary-selection');
const guestError = document.querySelector('#guest-error');
const bookingForm = document.querySelector('#reservation-form');
const bookingMessage = document.querySelector('#booking-message');
const confirmButton = document.querySelector('#confirm-booking');
const supabaseConfig = window.GB_SUPABASE_CONFIG;
const supabaseClient = window.supabase?.createClient
  && supabaseConfig?.url?.startsWith('https://')
  && !supabaseConfig.url.includes('YOUR_PROJECT_REF')
  && supabaseConfig.publishableKey
  && !supabaseConfig.publishableKey.includes('YOUR_SUPABASE_PUBLISHABLE_KEY')
  ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.publishableKey)
  : null;
let availabilityRequest = 0;
let bookingPending = false;
let rates = null;
let rateRequest;
let reviewedTotal;
let reviewing = false;
const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2
});
const money = paise => currency.format(paise / 100);
const rateLabels = floorInputs.map(input => {
  const container = input.nextElementSibling;
  const rate = document.createElement('span');
  rate.className = 'rate';
  rate.textContent = 'Loading rates…';
  rate.id = 'rate-' + input.dataset.floorId;
  input.setAttribute('aria-describedby', rate.id);
  container.append(rate);
  return { input, rate };
});

function floorPrice(input) {
  return rates?.get(Number(input.dataset.floorId)) ?? null;
}

function renderPrices() {
  for (const { input, rate } of rateLabels) {
    const price = floorPrice(input);
    rate.textContent = price != null ? money(price) + ' per floor / night' :
      rates ? 'Floor rate pending' : 'Rates unavailable';
  }
  const prices = selectedFloors().map(floorPrice);
  const nightly = prices.length && prices.every(p => p != null)
    ? prices.reduce((sum, p) => sum + p, 0) : null;
  const nights = (checkout.valueAsNumber - checkin.valueAsNumber) / 86400000;
  const total = nightly != null && nights > 0 ? nightly * nights : null;
  document.querySelector('#nightly').textContent = nightly != null ? money(nightly) :
    !prices.length ? 'Select a floor' : rates ? 'Rate pending' : 'Unavailable';
  document.querySelector('#total-label').textContent = nights > 0
    ? 'Total · ' + nights + (nights === 1 ? ' night' : ' nights') : 'Stay total';
  document.querySelector('#stay-total').textContent = total == null ? '—' : money(total);
  return total;
}

async function fetchRates() {
  try {
    const { data, error } = await supabaseClient.rpc('get_floor_rates');
    if (error || !Array.isArray(data)) throw new Error();
    const next = new Map();
    for (const row of data) {
      const id = Number(row.floor_id);
      next.set(id, row.nightly_price == null ? null : Math.round(Number(row.nightly_price) * 100));
    }
    rates = next;
  } catch {
    rates = null;
  }
  renderPrices();
}

function refreshRates() {
  if (!rateRequest) rateRequest = fetchRates().finally(() => { rateRequest = null; });
  return rateRequest;
}
// Yelagiri uses IST year-round, regardless of the guest's time zone.
function propertyDay() {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
}
function updateDateLimits() {
  checkin.min = propertyDay();
  const start = checkin.value > checkin.min ? checkin.value : checkin.min;
  checkout.min = new Date(Date.parse(start) + 86400000).toISOString().slice(0, 10);
}
updateDateLimits();

function selectedFloors() {
  return floorInputs.filter((input) => input.checked);
}

function formatDate(value) {
  return new Date(value + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function updateBookingSummary() {
  const selected = selectedFloors();
  const validDates = checkin.validity.valid && checkout.validity.valid && checkout.value > checkin.value;
  const party = guestDetails();
  document.querySelector('#date-error').textContent = checkin.value && checkin.value < checkin.min
    ? 'Choose a check-in date from today onwards.'
    : checkin.value && checkout.value && checkout.value <= checkin.value
    ? 'Check out must be after check in.'
    : '';
  guestError.textContent = party.error;
  document.querySelector('#summary-extras').textContent = selectedExtras().join(', ') || 'None';
  const roomCount = selected.length * 2;
  document.querySelector('#room-count').textContent = roomCount + (roomCount === 1 ? ' room' : ' rooms') + ' selected';
  summaryGuests.textContent = party.label;
  if (checkin.value && checkout.value && checkout.value > checkin.value) {
    summaryDates.textContent = formatDate(checkin.value) + ' – ' + formatDate(checkout.value);
  } else if (checkin.value || checkout.value) {
    summaryDates.textContent = checkin.value ? 'Add check-out date' : 'Add check-in date';
  } else {
    summaryDates.textContent = 'Choose your dates';
  }
  summarySelection.textContent = selected.length
    ? selected.map((floor) => floor.dataset.villa + ' · ' + floor.dataset.floor + ' · 2 rooms').join('; ')
    : 'Choose one or more floors to continue.';
  renderPrices();
  checkButton.disabled = reviewing || !validDates || selected.length === 0 || Boolean(party.error);
  document.querySelector('#selection-error').textContent = '';
  floorInputs.forEach((input) => {
    input.closest('.floor-row').querySelector('i').textContent = input.checked ? '✓' : '＋';
  });
}

async function loadAvailability() {
  const requestId = ++availabilityRequest;
  const status = document.querySelector('#availability-status');
  status.textContent = '';
  floorInputs.forEach((input) => {
    input.disabled = false;
    input.closest('.floor-row').querySelector('small').textContent = '2 rooms';
  });
  const checkIn = checkin.value;
  const checkOut = checkout.value;
  if (!checkIn || !checkOut || checkOut <= checkIn || checkIn < propertyDay()) return null;
  if (!supabaseClient) {
    status.textContent = 'Online booking is temporarily unavailable. Please reload the page.';
    return null;
  }
  status.textContent = 'Checking available floors…';
  let result;
  try {
    result = await supabaseClient.rpc('get_floor_availability', {
      p_check_in: checkIn,
      p_check_out: checkOut
    });
  } catch {
    if (requestId !== availabilityRequest) return null;
    status.textContent = 'Could not reach the booking database. Please try again.';
    return null;
  }
  const { data, error } = result;
  if (requestId !== availabilityRequest) return null;
  if (error || !Array.isArray(data)) {
    status.textContent = 'Could not check live availability. Please try again.';
    return null;
  }
  const availableByFloor = new Map(data.map((row) => [Number(row.floor_id), row.available]));
  floorInputs.forEach((input) => {
    const available = availableByFloor.get(Number(input.dataset.floorId)) === true;
    input.disabled = available === false;
    if (available === false && input.checked) input.checked = false;
    const detail = input.closest('.floor-row').querySelector('small');
    detail.textContent = available === false ? 'Unavailable for these dates' : '2 rooms · Available';
  });
  updateBookingSummary();
  const count = floorInputs.filter(input => !input.disabled).length;
  status.textContent = count ? count + (count === 1 ? ' floor available' : ' floors available') + ' for your dates.' : 'No floors available. Try different dates.';
  return availableByFloor;
}

checkin.addEventListener('change', () => {
  updateDateLimits();
  if (checkout.value && checkout.value <= checkin.value) checkout.value = '';
  updateBookingSummary();
  loadAvailability();
});
checkout.addEventListener('change', () => { updateBookingSummary(); loadAvailability(); });
guests.addEventListener('input', updateBookingSummary);
guests.addEventListener('change', updateBookingSummary);
extraInputs.forEach(input => input.addEventListener('change', updateBookingSummary));
floorInputs.forEach((input) => input.addEventListener('change', updateBookingSummary));

checkButton.addEventListener('click', async () => {
  if (checkButton.disabled) {
    document.querySelector('#selection-error').textContent = 'Choose valid dates and at least one full floor to continue.';
    return;
  }
  if (!supabaseClient) {
    document.querySelector('#selection-error').textContent = 'Online booking is not connected yet. Add the Supabase project URL and publishable key to supabase-config.js.';
    return;
  }
  reviewing = true;
  checkButton.disabled = true;
  checkButton.firstChild.textContent = 'Checking availability… ';
  const selection = selectedFloors();
  const dates = [checkin.value, checkout.value];
  const [availability] = await Promise.all([loadAvailability(), refreshRates()]);
  reviewing = false;
  checkButton.firstChild.textContent = 'Review your stay ';
  updateBookingSummary();
  if (!availability || guestDetails().error) return;
  if (dates[0] !== checkin.value || dates[1] !== checkout.value || dates[0] < propertyDay() ||
      selection.length !== selectedFloors().length || selection.some(input => !input.checked)) {
    document.querySelector('#selection-error').textContent = 'Your dates or available floors changed. Please review your selection.';
    return;
  }
  if (!rates) {
    document.querySelector('#selection-error').textContent = 'Could not load current prices. Please try again.';
    return;
  }
  const selected = selectedFloors();
  if (selected.length === 0) {
    document.querySelector('#selection-error').textContent = 'The selected floors are unavailable. Choose another floor and try again.';
    return;
  }
  if (selected.some((floor) => availability.get(Number(floor.dataset.floorId)) !== true)) {
    document.querySelector('#selection-error').textContent = 'One or more selected floors are unavailable. Update your selection and try again.';
    return;
  }
  const selectedNames = selected.map((floor) => floor.dataset.villa + ', ' + floor.dataset.floor.toLowerCase());
  document.querySelector('#dialog-selection').textContent = formatDate(checkin.value) + ' to ' + formatDate(checkout.value) + ' · ' + (selected.length * 2) + ' rooms · ' + guestDetails().label + ' · ' + selectedNames.join('; ');
  const extras = selectedExtras();
  if (extras.length) document.querySelector('#dialog-selection').textContent += ' · Requested: ' + extras.join(', ');
  bookingMessage.textContent = '';
  reviewedTotal = renderPrices();
  document.querySelector('#dialog-total').textContent = reviewedTotal == null
    ? 'Rate pending. This reservation will have no confirmed price.'
    : 'Stay total ' + money(reviewedTotal);
  availabilityDialog.showModal();
});

bookingForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabaseClient || confirmButton.disabled || bookingPending) return;
  if (checkin.value < propertyDay()) {
    bookingMessage.textContent = 'Close this window and choose a new check-in date.';
    confirmButton.disabled = true;
    return;
  }
  const party = guestDetails();
  if (party.error) {
    bookingMessage.textContent = party.error;
    return;
  }
  bookingPending = true;
  confirmButton.disabled = true;
  confirmButton.textContent = 'Confirming…';
  bookingMessage.textContent = '';
  let result;
  try {
    const details = {
      p_expected_total: reviewedTotal == null ? null : reviewedTotal / 100,
      p_guest_name: document.querySelector('#guest-name').value.trim(),
      p_guest_email: document.querySelector('#guest-email').value.trim(),
      p_guest_phone: document.querySelector('#guest-phone').value.trim(),
      p_check_in: checkin.value,
      p_check_out: checkout.value,
      p_floor_ids: selectedFloors().map((floor) => Number(floor.dataset.floorId))
    };
    const extras = selectedExtras();
    details.p_guests = party.count;
    result = extras.length
      ? await supabaseClient.rpc('reserve_with_extras', { ...details, p_extras: extras })
      : await supabaseClient.rpc('reserve_at_price', details);
  } catch {
    bookingPending = false;
    bookingMessage.textContent = 'We could not reach the booking database. Please try again.';
    confirmButton.disabled = false;
    confirmButton.textContent = 'Confirm booking';
    return;
  }
  const { data, error } = result;
  if (error) {
    if (error.message.includes('Booking price changed')) {
      await refreshRates();
      reviewedTotal = renderPrices();
      document.querySelector('#dialog-total').textContent = reviewedTotal == null
        ? 'Price unavailable. Close and review your stay again.' : 'New stay total ' + money(reviewedTotal);
      bookingMessage.textContent = 'The price changed. No booking was made. Please review the new total.';
      confirmButton.disabled = reviewedTotal == null;
      bookingPending = false;
      confirmButton.textContent = 'Confirm booking';
      return;
    }
    bookingMessage.textContent = error.code === 'PGRST202'
      ? 'Online booking with additional features is temporarily unavailable. Please contact the property.'
      : error.message.includes('just booked')
      ? 'Those rooms were just reserved. Close this window and choose another available floor.'
      : 'We could not complete this booking. Please check your details and try again.';
    const previous = selectedFloors();
    await loadAvailability();
    bookingPending = false;
    confirmButton.disabled = previous.some(input => !input.checked) || error.message.includes('just booked');
    if (confirmButton.disabled) bookingMessage.textContent = 'Availability changed. Close this window and review your floors again.';
    confirmButton.textContent = 'Confirm booking';
    return;
  }
  bookingPending = false;
  bookingMessage.textContent = 'Your booking is confirmed. Reference: ' + String(data).slice(0, 8).toUpperCase();
  confirmButton.textContent = 'Booking confirmed';
  bookingForm.querySelectorAll('input').forEach((input) => { input.disabled = true; });
  await loadAvailability();
});

function closeReservation() {
  if (!bookingPending) availabilityDialog.close();
}
document.querySelector('#close-dialog').addEventListener('click', closeReservation);
availabilityDialog.addEventListener('close', () => {
  bookingForm.reset();
  bookingForm.querySelectorAll('input').forEach(input => { input.disabled = false; });
  confirmButton.disabled = false;
  confirmButton.textContent = 'Confirm booking';
});
availabilityDialog.addEventListener('cancel', event => {
  if (bookingPending) event.preventDefault();
});
document.querySelector('#dialog-back').addEventListener('click', closeReservation);
availabilityDialog.addEventListener('click', (event) => {
  if (event.target === availabilityDialog) closeReservation();
});

updateBookingSummary();
refreshRates();
function refreshStay() {
  if (document.hidden) return;
  if (checkin.min !== propertyDay()) {
    updateDateLimits();
    updateBookingSummary();
    if (!availabilityDialog.open) loadAvailability();
  }
  refreshRates();
}
window.addEventListener('focus', refreshStay);
document.addEventListener('visibilitychange', refreshStay);
setInterval(refreshStay, 15000);

document.querySelector('.date-grid').addEventListener('submit', event => {
  event.preventDefault();
  if (checkout.value <= checkin.value) {
    checkout.focus();
    updateBookingSummary();
    return;
  }
  document.querySelector('#villas').scrollIntoView();
  loadAvailability();
});

const photos = [...document.querySelectorAll('.gallery-grid img')];
const viewer = document.querySelector('#viewer');
const hero = document.querySelector('.hero');
function bindArrows(root, step) {
  root.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => step(Number(button.dataset.step)));
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') step(1);
    if (event.key === 'ArrowLeft') step(-1);
  });
}

const menu = document.querySelector('#site-menu');
const menuButton = document.querySelector('.menu-toggle');
function setMenu(open) {
  menu.hidden = !open;
  menuButton.setAttribute('aria-expanded', String(open));
}
menuButton.addEventListener('click', () => setMenu(menu.hidden));
document.addEventListener('click', event => {
  if (!menu.hidden && !menuButton.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !menu.hidden) {
    setMenu(false);
    menuButton.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!menu.hidden && !event.target.closest('.header-actions')) setMenu(false);
});

function setupTour() {
  const tour = hero.parentElement;
  const header = document.querySelector('.site-header');
  const scene = hero.querySelector('.scene');
  const strip = hero.querySelector('.photo-strip');
  const link = hero.querySelector('.scene-link');
  const counter = hero.querySelector('.slides span');
  const progress = hero.querySelector('.slides i b');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const featured = [[9, 'The villas'], [0, 'The balcony'], [8, 'The bedroom'], [14, 'The hillside']];
  const frames = featured.map(([id, name], index) => {
    const photo = photos.find(item => item.getAttribute('src') === 'property/' + id + '.jpg');
    const image = index ? photo.cloneNode() : scene.querySelector('img');
    image.loading = 'eager';
    image.className = 'hero-image';
    const panel = document.createElement('div');
    panel.className = 'frame';
    panel.append(image);
    scene.append(panel);
    return {panel, image, name, photo};
  });

  let current = -1;
  let scrollPosition = 0;
  let position = 0;
  let target = 0;
  let headerHeight, stripHeight, travel;
  let animation;
  let lastTime;
  const clamp = n => Math.min(1, Math.max(0, n));

  function draw(time) {
    animation = null;
    const dt = lastTime ? Math.min(50, time - lastTime) : 16;
    lastTime = time;
    position += (target - position) * (1 - Math.exp(-dt / 108));
    if (reduced.matches || Math.abs(target - position) < .001) position = target;
    const length = frames.length;
    const wrapped = ((position % length) + length) % length;
    const selected = Math.round(wrapped) % length;

    // Each frame slides over its neighbour while the image inside moves more slowly.
    frames.forEach(({panel, image}, index) => {
      const distance = (index - wrapped + length * 1.5) % length - length / 2;
      panel.hidden = Math.abs(distance) >= 1;
      if (!panel.hidden) {
        panel.style.transform = 'translate3d(' + (distance * 100) + '%,0,0)';
        image.style.transform = 'translate3d(' + (-distance * 62) + '%,0,0) scale(' + (1 + Math.abs(distance) * .1) + ')';
      }
    });
    link.style.setProperty('--drift', (Math.round(position) - position) * 12 + 'vw');
    if (selected !== current) {
      current = selected;
      const caption = document.createElement('span');
      caption.textContent = frames[current].name;
      link.querySelector('span').replaceWith(caption);
      link.setAttribute('aria-label', 'Open photo of ' + frames[current].name.toLowerCase());
      counter.textContent = String(current + 1).padStart(2, '0');
      progress.style.transform = 'scaleX(' + ((current + 1) / length) + ')';
    }
    if (position !== target) animation = requestAnimationFrame(draw);
    else lastTime = null;
  }

  function moveTo(value) {
    if (value === target && current >= 0) return;
    target = value;
    if (!animation) animation = requestAnimationFrame(draw);
  }

  function updateScroll() {
    document.body.classList.toggle('scrolled', scrollY > 60);
    if (!tour.classList.contains('pinned')) return;
    const top = headerHeight - scrollY;
    const expansion = clamp(1 - top / headerHeight);
    const remaining = 1 - expansion;
    hero.style.setProperty('--edge', (remaining * 5) + 'vw');
    hero.style.setProperty('--corner', (remaining * 21) + 'px');
    hero.style.setProperty('--crop', (remaining * headerHeight - expansion * stripHeight) + 'px');
    strip.style.opacity = clamp(1 - expansion * 2);
    strip.inert = expansion > .5;
    // Use whole steps so a pause mid-scroll always leaves one photo in view.
    const distance = clamp(-top / travel) * (frames.length - 1);
    if (Math.abs(distance - scrollPosition) > .54) {
      const next = Math.round(distance);
      moveTo(target + next - scrollPosition);
      scrollPosition = next;
    }
  }

  function measure() {
    headerHeight = header.offsetHeight;
    stripHeight = strip.offsetHeight;
    tour.classList.toggle('pinned', !reduced.matches && innerHeight > headerHeight + 320);
    travel = Math.max(1, tour.offsetHeight - hero.offsetHeight);
    hero.style.removeProperty('--crop');
    hero.style.removeProperty('--edge');
    hero.style.removeProperty('--corner');
    strip.style.opacity = '';
    strip.inert = false;
    if (!tour.classList.contains('pinned')) {
      scrollPosition = 0;
      moveTo(Math.max(current, 0));
    }
    updateScroll();
  }
  bindArrows(hero, step => moveTo(target + step));
  let touchStart;
  scene.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') touchStart = event;
  });
  scene.addEventListener('pointercancel', () => { touchStart = null; });
  scene.addEventListener('pointerup', event => {
    if (event.pointerId !== touchStart?.pointerId) return;
    const dx = event.clientX - touchStart.clientX;
    const dy = event.clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(dx) > Math.max(46, Math.abs(dy) * 1.5)) {
      moveTo(target - Math.sign(dx));
      event.preventDefault();
    }
  });
  const openFeatured = () => openPhoto(photos.indexOf(frames[current].photo));
  link.addEventListener('click', openFeatured);
  scene.addEventListener('click', () => {
    if (current >= 0 && position === target) openFeatured();
  });
  window.addEventListener('scroll', updateScroll, {passive:true});
  window.addEventListener('resize', measure);
  reduced.addEventListener('change', measure);
  new ResizeObserver(measure).observe(header);
  measure();
  if (!animation) animation = requestAnimationFrame(draw);
}


let photoIndex = 0;
function showPhoto(index) {
  photoIndex = (index + photos.length) % photos.length;
  // Use a fresh image so the viewer never paints a previous selection.
  const picture = photos[photoIndex].cloneNode();
  picture.loading = 'eager';
  viewer.querySelector('img').replaceWith(picture);
  viewer.querySelector('.slides span').textContent = (photoIndex + 1) + ' / ' + photos.length + ' · ' + picture.alt;
}
bindArrows(viewer, step => showPhoto(photoIndex + step));
function openPhoto(index) {
  showPhoto(index);
  viewer.showModal();
}
photos.forEach((photo, index) => photo.parentElement.addEventListener('click', () => openPhoto(index)));
setupTour();
viewer.querySelector('.dialog-close').onclick = () => viewer.close();
viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
const more = document.querySelector('.more');
more.onclick = () => {
  const expanded = more.getAttribute('aria-expanded') === 'true';
  photos.slice(5).forEach(photo => photo.parentElement.hidden = expanded);
  more.setAttribute('aria-expanded', String(!expanded));
  more.textContent = expanded ? 'View all 15 photos' : 'Show fewer photos';
  if (expanded) document.querySelector('#pictures').scrollIntoView();
};
