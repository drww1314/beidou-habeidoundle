const stars = [
  { name: "天枢", ra: 11.06213, dec: 61.7508 },
  { name: "天璇", ra: 11.03069, dec: 56.3824 },
  { name: "天玑", ra: 11.89717, dec: 53.6948 },
  { name: "天权", ra: 12.25708, dec: 57.0326 },
  { name: "玉衡", ra: 12.90047, dec: 55.9598 },
  { name: "开阳", ra: 13.39875, dec: 54.9254 },
  { name: "摇光", ra: 13.79234, dec: 49.3133 },
];

const bowlLines = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [3, 4],
  [4, 5],
  [5, 6],
];

const canvas = document.querySelector("#skyCanvas");
const ctx = canvas.getContext("2d");
const datetimeInput = document.querySelector("#datetimeInput");
const latInput = document.querySelector("#latInput");
const lonInput = document.querySelector("#lonInput");
const directionLabel = document.querySelector("#directionLabel");
const angleLabel = document.querySelector("#angleLabel");
const visibilityText = document.querySelector("#visibilityText");
const seasonText = document.querySelector("#seasonText");
const locationButton = document.querySelector("#locationButton");
const nowButton = document.querySelector("#nowButton");

function pad(value) {
  return String(value).padStart(2, "0");
}

function toLocalInputValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function toDegrees(radians) {
  return (radians * 180) / Math.PI;
}

function normalizeDegrees(degrees) {
  return ((degrees % 360) + 360) % 360;
}

function julianDate(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

function localSiderealTime(date, longitude) {
  const jd = julianDate(date);
  const days = jd - 2451545.0;
  const gmst = 280.46061837 + 360.98564736629 * days;
  return normalizeDegrees(gmst + longitude);
}

function horizontalPosition(star, date, lat, lon) {
  const lst = localSiderealTime(date, lon);
  const hourAngle = toRadians(normalizeDegrees(lst - star.ra * 15));
  const latitude = toRadians(lat);
  const declination = toRadians(star.dec);

  const sinAlt =
    Math.sin(declination) * Math.sin(latitude) +
    Math.cos(declination) * Math.cos(latitude) * Math.cos(hourAngle);
  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const y = -Math.sin(hourAngle);
  const x =
    Math.tan(declination) * Math.cos(latitude) -
    Math.sin(latitude) * Math.cos(hourAngle);
  const azimuth = normalizeDegrees(toDegrees(Math.atan2(y, x)));

  return {
    ...star,
    alt: toDegrees(altitude),
    az: azimuth,
  };
}

function skyToCanvas(point, size) {
  const center = size / 2;
  const radius = size * 0.43;
  const zenithDistance = Math.max(0, Math.min(180, 90 - point.alt));
  const r = (zenithDistance / 90) * radius;
  const az = toRadians(point.az);
  return {
    x: center + r * Math.sin(az),
    y: center - r * Math.cos(az),
    visible: point.alt >= 0,
  };
}

function compassDirection(angle) {
  const sectors = [
    "正北",
    "东北",
    "正东",
    "东南",
    "正南",
    "西南",
    "正西",
    "西北",
  ];
  return sectors[Math.round(normalizeDegrees(angle) / 45) % 8];
}

function drawCompass(size) {
  const center = size / 2;
  const radius = size * 0.43;

  ctx.clearRect(0, 0, size, size);
  const gradient = ctx.createRadialGradient(center, center, size * 0.08, center, center, radius);
  gradient.addColorStop(0, "#102533");
  gradient.addColorStop(1, "#050b12");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 1;
  [0.33, 0.66].forEach((scale) => {
    ctx.beginPath();
    ctx.arc(center, center, radius * scale, 0, Math.PI * 2);
    ctx.stroke();
  });

  const labels = [
    ["北", center, center - radius - 18],
    ["东", center + radius + 18, center + 5],
    ["南", center, center + radius + 28],
    ["西", center - radius - 18, center + 5],
  ];

  ctx.fillStyle = "rgba(238,248,251,0.82)";
  ctx.font = "28px system-ui, sans-serif";
  ctx.textAlign = "center";
  labels.forEach(([label, x, y]) => ctx.fillText(label, x, y));
}

function drawSky(points) {
  const size = canvas.width;
  drawCompass(size);
  const plotted = points.map((point) => skyToCanvas(point, size));

  ctx.lineCap = "round";
  bowlLines.forEach(([start, end]) => {
    ctx.beginPath();
    ctx.moveTo(plotted[start].x, plotted[start].y);
    ctx.lineTo(plotted[end].x, plotted[end].y);
    ctx.strokeStyle = plotted[start].visible && plotted[end].visible ? "#f1c65b" : "#46535f";
    ctx.lineWidth = 5;
    ctx.stroke();
  });

  plotted.forEach((point, index) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = point.visible ? "#f1c65b" : "#6d7a85";
    ctx.fill();

    ctx.fillStyle = point.visible ? "#eef8fb" : "#89939b";
    ctx.font = "19px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(points[index].name, point.x, point.y - 16);
  });

  const attach = plotted[3];
  const tip = plotted[6];
  const angle = Math.atan2(tip.y - attach.y, tip.x - attach.x);
  const arrowEndX = tip.x + Math.cos(angle) * 34;
  const arrowEndY = tip.y + Math.sin(angle) * 34;

  ctx.strokeStyle = "#67d4ff";
  ctx.fillStyle = "#67d4ff";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(attach.x, attach.y);
  ctx.lineTo(arrowEndX, arrowEndY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(arrowEndX, arrowEndY);
  ctx.lineTo(arrowEndX - Math.cos(angle - 0.45) * 18, arrowEndY - Math.sin(angle - 0.45) * 18);
  ctx.lineTo(arrowEndX - Math.cos(angle + 0.45) * 18, arrowEndY - Math.sin(angle + 0.45) * 18);
  ctx.closePath();
  ctx.fill();
}

function update() {
  const date = datetimeInput.value ? new Date(datetimeInput.value) : new Date();
  const lat = Number(latInput.value);
  const lon = Number(lonInput.value);

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return;
  }

  const positions = stars.map((star) => horizontalPosition(star, date, lat, lon));
  drawSky(positions);

  const tip = positions[6];
  const visibleCount = positions.filter((star) => star.alt >= 0).length;
  const direction = compassDirection(tip.az);

  directionLabel.textContent = `斗柄指向：${direction}`;
  angleLabel.textContent = `${Math.round(tip.az)}°`;
  visibilityText.textContent =
    visibleCount === 7
      ? `北斗七星全部在地平线上，摇光高度约 ${tip.alt.toFixed(1)}°。`
      : `当前有 ${visibleCount} 颗在地平线上，摇光高度约 ${tip.alt.toFixed(1)}°。`;
  seasonText.textContent = `传统说法“斗柄指东为春、指南为夏、指西为秋、指北为冬”，此刻约指向${direction}。`;
}

function setNow() {
  datetimeInput.value = toLocalInputValue(new Date());
  update();
}

datetimeInput.addEventListener("input", update);
latInput.addEventListener("input", update);
lonInput.addEventListener("input", update);
nowButton.addEventListener("click", setNow);

locationButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    visibilityText.textContent = "这个浏览器不支持定位，可以手动输入经纬度。";
    return;
  }

  locationButton.disabled = true;
  locationButton.textContent = "正在定位";

  navigator.geolocation.getCurrentPosition(
    (position) => {
      latInput.value = position.coords.latitude.toFixed(4);
      lonInput.value = position.coords.longitude.toFixed(4);
      locationButton.disabled = false;
      locationButton.textContent = "使用手机定位";
      update();
    },
    () => {
      locationButton.disabled = false;
      locationButton.textContent = "使用手机定位";
      visibilityText.textContent = "没有拿到定位权限，可以手动输入经纬度。";
    },
    { enableHighAccuracy: true, timeout: 8000 },
  );
});

setNow();
