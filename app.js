const beidouStars = [
  { name: "天枢", ra: 11.06213, dec: 61.7508 },
  { name: "天璇", ra: 11.03069, dec: 56.3824 },
  { name: "天玑", ra: 11.89717, dec: 53.6948 },
  { name: "天权", ra: 12.25708, dec: 57.0326 },
  { name: "玉衡", ra: 12.90047, dec: 55.9598 },
  { name: "开阳", ra: 13.39875, dec: 54.9254 },
  { name: "摇光", ra: 13.79234, dec: 49.3133 },
];

const santaiStars = [
  { name: "上台一", ra: 8.98679, dec: 48.0418 },
  { name: "上台二", ra: 9.06042, dec: 47.1565 },
  { name: "中台一", ra: 10.28495, dec: 42.9144 },
  { name: "中台二", ra: 10.37215, dec: 41.4994 },
  { name: "下台一", ra: 11.30798, dec: 33.0943 },
  { name: "下台二", ra: 11.30304, dec: 31.5292 },
];

const beidouLines = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [3, 4],
  [4, 5],
  [5, 6],
];

const santaiLines = [
  [0, 1],
  [2, 3],
  [4, 5],
];

const canvas = document.querySelector("#skyCanvas");
const ctx = canvas.getContext("2d");
const datetimeInput = document.querySelector("#datetimeInput");
const latInput = document.querySelector("#latInput");
const lonInput = document.querySelector("#lonInput");
const directionLabel = document.querySelector("#directionLabel");
const angleLabel = document.querySelector("#angleLabel");
const handleDetail = document.querySelector("#handleDetail");
const visibilityText = document.querySelector("#visibilityText");
const seasonText = document.querySelector("#seasonText");
const locationButton = document.querySelector("#locationButton");
const nowButton = document.querySelector("#nowButton");
const bestTimeText = document.querySelector("#bestTimeText");
const bestBadge = document.querySelector("#bestBadge");
const handleAltitude = document.querySelector("#handleAltitude");
const visibleCount = document.querySelector("#visibleCount");
const santaiStatus = document.querySelector("#santaiStatus");
const timezoneText = document.querySelector("#timezoneText");

function pad(value) {
  return String(value).padStart(2, "0");
}

function toLocalInputValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function formatTime(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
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

function greenwichSiderealTime(date) {
  const jd = julianDate(date);
  const t = (jd - 2451545.0) / 36525;
  const theta =
    280.46061837 +
    360.98564736629 * (jd - 2451545.0) +
    0.000387933 * t * t -
    (t * t * t) / 38710000;
  return normalizeDegrees(theta);
}

function localSiderealTime(date, longitude) {
  return normalizeDegrees(greenwichSiderealTime(date) + longitude);
}

function refractionCorrection(altitude) {
  if (altitude < -1 || altitude > 89.9) {
    return 0;
  }

  const correction =
    1.02 / Math.tan(toRadians(altitude + 10.3 / (altitude + 5.11))) / 60;
  return correction;
}

function horizontalPosition(star, date, lat, lon) {
  const lst = localSiderealTime(date, lon);
  const hourAngle = toRadians(normalizeDegrees(lst - star.ra * 15));
  const latitude = toRadians(lat);
  const declination = toRadians(star.dec);

  const sinAlt =
    Math.sin(declination) * Math.sin(latitude) +
    Math.cos(declination) * Math.cos(latitude) * Math.cos(hourAngle);
  const geometricAlt = toDegrees(Math.asin(Math.max(-1, Math.min(1, sinAlt))));

  const y = -Math.sin(hourAngle);
  const x =
    Math.tan(declination) * Math.cos(latitude) -
    Math.sin(latitude) * Math.cos(hourAngle);
  const azimuth = normalizeDegrees(toDegrees(Math.atan2(y, x)));

  return {
    ...star,
    alt: geometricAlt + refractionCorrection(geometricAlt),
    az: azimuth,
  };
}

function solarPosition(date, lat, lon) {
  const jd = julianDate(date);
  const n = jd - 2451545.0;
  const meanLongitude = normalizeDegrees(280.46646 + 0.98564736 * n);
  const meanAnomaly = normalizeDegrees(357.52911 + 0.98560028 * n);
  const anomalyRad = toRadians(meanAnomaly);
  const eclipticLongitude =
    meanLongitude +
    1.914602 * Math.sin(anomalyRad) +
    0.019993 * Math.sin(2 * anomalyRad) +
    0.000289 * Math.sin(3 * anomalyRad);
  const obliquity = 23.439291 - 0.00000036 * n;
  const lambda = toRadians(eclipticLongitude);
  const epsilon = toRadians(obliquity);

  const ra = normalizeDegrees(toDegrees(Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda)))) / 15;
  const dec = toDegrees(Math.asin(Math.sin(epsilon) * Math.sin(lambda)));

  return horizontalPosition({ name: "太阳", ra, dec }, date, lat, lon);
}

function skyToCanvas(point, size) {
  const center = size / 2;
  const radius = size * 0.41;
  const zenithDistance = Math.max(0, Math.min(105, 90 - point.alt));
  const r = Math.min(1.08, (zenithDistance / 90) * 1.34) * radius;
  const az = toRadians(point.az);
  return {
    x: center + r * Math.sin(az),
    y: center - r * Math.cos(az),
    visible: point.alt >= 0,
  };
}

function handleBearing(beidouPositions, size = 1000) {
  const base = skyToCanvas(beidouPositions[3], size);
  const tip = skyToCanvas(beidouPositions[6], size);
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  return normalizeDegrees(toDegrees(Math.atan2(dx, -dy)));
}

function compassDirection(angle) {
  const sectors = [
    "正北",
    "东北偏北",
    "东北",
    "东北偏东",
    "正东",
    "东南偏东",
    "东南",
    "东南偏南",
    "正南",
    "西南偏南",
    "西南",
    "西南偏西",
    "正西",
    "西北偏西",
    "西北",
    "西北偏北",
  ];
  return sectors[Math.round(normalizeDegrees(angle) / 22.5) % 16];
}

function seasonTextForDirection(angle) {
  const cardinal = compassDirection(angle);
  if (angle >= 45 && angle < 135) return `传统说法“斗柄指东为春”，此刻斗柄约指向${cardinal}。`;
  if (angle >= 135 && angle < 225) return `传统说法“斗柄指南为夏”，此刻斗柄约指向${cardinal}。`;
  if (angle >= 225 && angle < 315) return `传统说法“斗柄指西为秋”，此刻斗柄约指向${cardinal}。`;
  return `传统说法“斗柄指北为冬”，此刻斗柄约指向${cardinal}。`;
}

function drawCompass(size) {
  const center = size / 2;
  const radius = size * 0.41;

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

  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  [0.33, 0.66].forEach((scale) => {
    ctx.beginPath();
    ctx.arc(center, center, radius * scale, 0, Math.PI * 2);
    ctx.stroke();
  });

  for (let az = 0; az < 360; az += 15) {
    const rad = toRadians(az);
    const outer = radius + 2;
    const inner = radius - (az % 45 === 0 ? 18 : 9);
    ctx.beginPath();
    ctx.moveTo(center + outer * Math.sin(rad), center - outer * Math.cos(rad));
    ctx.lineTo(center + inner * Math.sin(rad), center - inner * Math.cos(rad));
    ctx.strokeStyle = az % 45 === 0 ? "rgba(255,255,255,0.34)" : "rgba(255,255,255,0.16)";
    ctx.lineWidth = az % 45 === 0 ? 2 : 1;
    ctx.stroke();
  }

  const labels = [
    ["北", 0],
    ["东", 90],
    ["南", 180],
    ["西", 270],
  ];

  ctx.fillStyle = "rgba(238,248,251,0.88)";
  ctx.font = "28px system-ui, sans-serif";
  ctx.textAlign = "center";
  labels.forEach(([label, az]) => {
    const rad = toRadians(az);
    ctx.fillText(label, center + (radius + 34) * Math.sin(rad), center - (radius + 26) * Math.cos(rad) + 8);
  });
}

function drawLines(points, plotted, lines, color, dimColor, width) {
  ctx.lineCap = "round";
  lines.forEach(([start, end]) => {
    ctx.beginPath();
    ctx.moveTo(plotted[start].x, plotted[start].y);
    ctx.lineTo(plotted[end].x, plotted[end].y);
    ctx.strokeStyle = plotted[start].visible && plotted[end].visible ? color : dimColor;
    ctx.lineWidth = width;
    ctx.stroke();
  });
}

function drawStars(points, plotted, color, dimColor, radius) {
  plotted.forEach((point, index) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = point.visible ? color : dimColor;
    ctx.fill();

    ctx.fillStyle = point.visible ? "#eef8fb" : "#89939b";
    ctx.font = points.length > 6 ? "20px system-ui, sans-serif" : "18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(points[index].name, point.x, point.y - radius - 10);
  });
}

function drawHandleArrow(beidouPositions, plotted) {
  const base = plotted[3];
  const tip = plotted[6];
  const angle = Math.atan2(tip.y - base.y, tip.x - base.x);
  const bearing = normalizeDegrees(toDegrees(Math.atan2(tip.x - base.x, base.y - tip.y)));
  const extension = 66;
  const arrowEndX = tip.x + Math.cos(angle) * extension;
  const arrowEndY = tip.y + Math.sin(angle) * extension;

  ctx.strokeStyle = "#67d4ff";
  ctx.fillStyle = "#67d4ff";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(arrowEndX, arrowEndY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(arrowEndX, arrowEndY);
  ctx.lineTo(arrowEndX - Math.cos(angle - 0.45) * 24, arrowEndY - Math.sin(angle - 0.45) * 24);
  ctx.lineTo(arrowEndX - Math.cos(angle + 0.45) * 24, arrowEndY - Math.sin(angle + 0.45) * 24);
  ctx.closePath();
  ctx.fill();

  const label = `${compassDirection(bearing)} ${Math.round(bearing)}°`;
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, arrowEndX, arrowEndY - 28);
}

function drawSky(beidouPositions, santaiPositions) {
  const size = canvas.width;
  drawCompass(size);

  const beidouPlotted = beidouPositions.map((point) => skyToCanvas(point, size));
  const santaiPlotted = santaiPositions.map((point) => skyToCanvas(point, size));

  drawLines(santaiPositions, santaiPlotted, santaiLines, "#7ee0a3", "#42534b", 5);
  drawStars(santaiPositions, santaiPlotted, "#7ee0a3", "#66737c", 7);
  drawLines(beidouPositions, beidouPlotted, beidouLines, "#f1c65b", "#46535f", 6);
  drawHandleArrow(beidouPositions, beidouPlotted);
  drawStars(beidouPositions, beidouPlotted, "#f1c65b", "#66737c", 9);
}

function allPositions(date, lat, lon) {
  return {
    beidou: beidouStars.map((star) => horizontalPosition(star, date, lat, lon)),
    santai: santaiStars.map((star) => horizontalPosition(star, date, lat, lon)),
    sun: solarPosition(date, lat, lon),
  };
}

function observationScore(positions) {
  const visibleBeidou = positions.beidou.filter((star) => star.alt >= 8).length;
  const visibleSantai = positions.santai.filter((star) => star.alt >= 8).length;
  const minBeidouAlt = Math.min(...positions.beidou.map((star) => star.alt));
  const minSantaiAlt = Math.min(...positions.santai.map((star) => star.alt));
  const handleAlt = positions.beidou[6].alt;
  const darkness = positions.sun.alt <= -12 ? 1 : positions.sun.alt <= -6 ? 0.5 : -1;

  return (
    darkness * 35 +
    visibleBeidou * 10 +
    visibleSantai * 5 +
    Math.max(0, Math.min(45, minBeidouAlt)) * 0.8 +
    Math.max(0, Math.min(45, minSantaiAlt)) * 0.35 +
    Math.max(0, Math.min(70, handleAlt)) * 0.3
  );
}

function tonightWindow(baseDate) {
  const start = new Date(baseDate);
  start.setHours(18, 0, 0, 0);
  if (baseDate.getHours() >= 12) {
    start.setDate(baseDate.getDate());
  }

  const end = new Date(start);
  end.setDate(start.getDate() + 1);
  end.setHours(6, 0, 0, 0);
  return { start, end };
}

function bestObservation(baseDate, lat, lon) {
  const { start, end } = tonightWindow(baseDate);
  let best = null;

  for (let t = start.getTime(); t <= end.getTime(); t += 10 * 60 * 1000) {
    const date = new Date(t);
    const positions = allPositions(date, lat, lon);
    const score = observationScore(positions);
    if (!best || score > best.score) {
      best = { date, positions, score };
    }
  }

  return best;
}

function update() {
  const date = datetimeInput.value ? new Date(datetimeInput.value) : new Date();
  const lat = Number(latInput.value);
  const lon = Number(lonInput.value);

  if (
    Number.isNaN(date.getTime()) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    directionLabel.textContent = "请检查日期、纬度和经度";
    angleLabel.textContent = "--°";
    handleDetail.textContent = "纬度范围为 -90 到 90，经度范围为 -180 到 180。";
    bestBadge.textContent = "待修正";
    bestTimeText.textContent = "输入有效的时间和位置后，会重新计算今晚最佳观测时间。";
    return;
  }

  const positions = allPositions(date, lat, lon);
  const bearing = handleBearing(positions.beidou);
  const direction = compassDirection(bearing);
  const beidouVisible = positions.beidou.filter((star) => star.alt >= 0).length;
  const santaiVisible = positions.santai.filter((star) => star.alt >= 0).length;
  const totalVisible = beidouVisible + santaiVisible;
  const tip = positions.beidou[6];
  const best = bestObservation(date, lat, lon);

  drawSky(positions.beidou, positions.santai);

  directionLabel.textContent = `斗柄箭头指向：${direction}`;
  angleLabel.textContent = `${Math.round(bearing)}°`;
  handleDetail.textContent = `以天权到摇光的连线为斗柄箭头，箭头方位 ${bearing.toFixed(1)}°；摇光高度 ${tip.alt.toFixed(1)}°。`;
  handleAltitude.textContent = `${tip.alt.toFixed(1)}°`;
  visibleCount.textContent = `${totalVisible}/13`;
  santaiStatus.textContent = `${santaiVisible}/6`;
  visibilityText.textContent = `当前北斗可见 ${beidouVisible}/7，三台星可见 ${santaiVisible}/6；太阳高度 ${positions.sun.alt.toFixed(1)}°。`;
  seasonText.textContent = seasonTextForDirection(bearing);

  if (best) {
    const bestVisible = best.positions.beidou.filter((star) => star.alt >= 8).length;
    const bestSantai = best.positions.santai.filter((star) => star.alt >= 8).length;
    const bestBearing = handleBearing(best.positions.beidou);
    bestBadge.textContent = best.positions.sun.alt <= -12 ? "深夜较佳" : "天色偏亮";
    bestTimeText.textContent = `今晚约 ${formatTime(best.date)} 最适合观察：北斗 ${bestVisible}/7 颗高度超过 8°，三台星 ${bestSantai}/6 颗高度超过 8°，斗柄箭头指向 ${compassDirection(bestBearing)}。`;
  }

  timezoneText.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone || "本机时间";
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
