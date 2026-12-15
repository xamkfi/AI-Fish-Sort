'use strict';

(function () {
  const PALETTE = [
    '#468ffa', '#22b8be', '#f4a54d', '#a28af4', '#fa7d88',
    '#7299bb', '#caae53', '#82b665', '#c27467', '#7185cc'
  ];

  const SEX_COLORS = {
    male: PALETTE[0],
    female: PALETTE[1],
    unknown: '#8797ac'
  };

  const SEX_LABELS = {
    male: 'Koiras',
    female: 'Naaras',
    unknown: 'Ei tiedossa'
  };
  const SEX_LABELS_LOWER = {
    male: 'koiras',
    female: 'naaras',
    unknown: 'ei tiedossa'
  };
  const BREAKDOWN_SEX_GROUPS = [
    { value: 'male', label: 'koiraat' },
    { value: 'female', label: 'naaraat' },
    { value: 'unknown', label: 'ei tiedossa' }
  ];
  const MAX_TOOLTIP_BREAKDOWN_ROWS = 18;

  const THEME_COLORS = ['text', 'axis', 'grid', 'accent', 'fill-start', 'fill-end', 'track', 'surface'];
  const theme = {};
  const speciesColors = new Map();
  const chartFont = { family: 'Inter, "Segoe UI", system-ui, sans-serif', size: 12 };
  const themeColor = name => () => theme[name];

  function readTheme() {
    const styles = getComputedStyle(document.body);
    THEME_COLORS.forEach(name => { theme[name] = styles.getPropertyValue('--chart-' + name).trim(); });
  }

  readTheme();
  new MutationObserver(function () {
    readTheme();
    if (typeof Chart !== 'undefined') {
      document.querySelectorAll('.chart-wrap canvas').forEach(function (canvas) {
        Chart.getChart(canvas)?.update('none');
      });
    }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  const TOOLTIP_OPTS = {
    backgroundColor: themeColor('surface'),
    titleColor: themeColor('text'),
    bodyColor: themeColor('text'),
    borderColor: themeColor('grid'),
    borderWidth: 1,
    padding: 10,
    titleFont: { size: 12, weight: '600' },
    bodyFont: { size: 12 }
  };

  function speciesColor(id) {
    if (!id) return '#8797ac';
    if (!speciesColors.has(id)) speciesColors.set(id, PALETTE[speciesColors.size % PALETTE.length]);
    return speciesColors.get(id);
  }

  function setSpeciesPalette(species) {
    species.forEach(row => speciesColor(row.id));
  }

  function destroyIfExists(chart) {
    if (chart) {
      const wrapper = chart.canvas.parentNode;
      const tooltip = wrapper && wrapper.querySelector('.chart-tooltip');
      if (tooltip) {
        tooltip.remove();
      }
      chart.destroy();
      if (wrapper) wrapper.style.removeProperty('--chart-height');
    }
    return null;
  }

  function categoryScale(vertical) {
    return {
      grid: { display: false },
      border: { display: false },
      ticks: {
        color: themeColor('axis'), font: chartFont, padding: 7, maxRotation: 0,
        autoSkip: !vertical, maxTicksLimit: vertical ? undefined : 8
      }
    };
  }

  function valueScale(title, decimals = 0) {
    return {
      beginAtZero: true,
      grid: { color: themeColor('grid'), drawTicks: false },
      border: { display: false, dash: [4, 4] },
      ticks: {
        color: themeColor('axis'), font: chartFont, padding: 7, maxTicksLimit: 6,
        precision: decimals, callback: value => formatFiNumber(value)
      },
      title: { display: true, text: title, color: themeColor('axis'), font: chartFont }
    };
  }

  function barOptions({ horizontal = false, stacked = false, legend = false, unit = 'Havaintoja', decimals = 0 } = {}) {
    const category = categoryScale(horizontal);
    const value = valueScale(unit, decimals);
    category.stacked = value.stacked = stacked;
    if (horizontal) {
      category.ticks.callback = function (index) {
        const label = this.getLabelForValue(index);
        const limit = this.chart.width < 420 ? 15 : 22;
        if (label.length <= limit) return label;
        const split = label.lastIndexOf(' ', limit);
        if (split <= 0) return label.slice(0, limit - 1) + '…';
        const tail = label.slice(split + 1);
        return [label.slice(0, split), tail.length > limit ? tail.slice(0, limit - 1) + '…' : tail];
      };
    }
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      indexAxis: horizontal ? 'y' : 'x',
      plugins: {
        legend: {
          display: legend, position: 'top', align: 'start',
          labels: { color: themeColor('text'), font: chartFont, usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 16 }
        },
        tooltip: TOOLTIP_OPTS
      },
      scales: horizontal ? { x: value, y: category } : { x: category, y: value }
    };
  }

  function renderChart(canvas, existing, config, height) {
    if (height) canvas.parentNode.style.setProperty('--chart-height', height + 'px');
    if (existing) {
      existing.data = config.data;
      existing.options = config.options;
      existing.update('none');
      return existing;
    }
    const title = canvas.closest('.chart-card').querySelector('h3').textContent;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', title);
    return new Chart(canvas, config);
  }

  function formatWeight(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return 'ei painoa';
    }

    return String(Number(value)) + ' g';
  }

  function formatBreakdownLine(item) {
    const species = item.species && item.species.finnishName
      ? item.species.finnishName
      : 'Tuntematon laji';

    return species + ', ' + formatWeight(item.weightG) + ': ' + item.count + ' kpl';
  }

  function formatFiNumber(value, decimals) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return '–';
    }

    const options = {};
    if (decimals !== undefined) {
      options.minimumFractionDigits = decimals;
      options.maximumFractionDigits = decimals;
    }

    return Number(value).toLocaleString('fi-FI', options);
  }

  function comparisonMetricValue(row, metric) {
    if (metric === 'count') {
      return Number(row.count || 0);
    }
    if (metric === 'totalWeightKg') {
      if (row.totalWeightKg !== null && row.totalWeightKg !== undefined) {
        return Number(row.totalWeightKg);
      }
      return row.totalWeightG === null || row.totalWeightG === undefined
        ? null
        : Number(row.totalWeightG) / 1000;
    }
    if (metric === 'avgWeightKg') {
      return row.avgWeightG === null || row.avgWeightG === undefined
        ? null
        : Number(row.avgWeightG) / 1000;
    }
    if (metric === 'avgLengthMm') {
      return row.avgLengthMm === null || row.avgLengthMm === undefined
        ? null
        : Number(row.avgLengthMm);
    }

    return null;
  }

  function comparisonMetricConfig(metric) {
    const configs = {
      count: { axisLabel: 'kpl', decimals: 0, stacked: true, unit: ' kpl' },
      totalWeightKg: { axisLabel: 'kg', decimals: 2, stacked: true, unit: ' kg' },
      avgWeightKg: { axisLabel: 'kg', decimals: 2, stacked: false, unit: ' kg' },
      avgLengthMm: { axisLabel: 'mm', decimals: 0, stacked: false, unit: ' mm' }
    };

    return configs[metric] || configs.count;
  }

  function formatComparisonValue(value, metric) {
    const config = comparisonMetricConfig(metric);
    return formatFiNumber(value, config.decimals) + config.unit;
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function groupedBreakdownSections(breakdown) {
    const sections = [];
    let visibleCount = 0;

    BREAKDOWN_SEX_GROUPS.forEach(function (group) {
      const items = breakdown.filter(function (item) {
        const sex = item.sex || 'unknown';
        return sex === group.value;
      });

      if (!items.length || visibleCount >= MAX_TOOLTIP_BREAKDOWN_ROWS) {
        return;
      }

      const section = {
        label: group.label,
        rows: []
      };

      items.slice(0, MAX_TOOLTIP_BREAKDOWN_ROWS - visibleCount).forEach(function (item) {
        section.rows.push(formatBreakdownLine(item));
        visibleCount += 1;
      });

      sections.push(section);
    });

    return {
      hiddenCount: breakdown.length - visibleCount,
      sections: sections
    };
  }

  function getOrCreateTooltip(chart) {
    const parent = chart.canvas.parentNode;
    let tooltip = parent.querySelector('.chart-tooltip');

    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.className = 'chart-tooltip';
      parent.appendChild(tooltip);
    }

    return tooltip;
  }

  function tooltipPointValue(point, valueReader) {
    if (typeof valueReader === 'function') {
      return valueReader(point);
    }

    if (point.parsed && point.parsed.x !== undefined) {
      return point.parsed.x;
    }

    return point.parsed ? point.parsed.y : '';
  }

  function tooltipPointColor(point) {
    const resolved = point.element?.options?.backgroundColor;
    if (typeof resolved === 'string') return resolved;
    const backgroundColor = point.dataset.backgroundColor;
    const borderColor = point.dataset.borderColor;

    if (Array.isArray(backgroundColor)) {
      return backgroundColor[point.dataIndex];
    }
    if (typeof backgroundColor === 'string') {
      return backgroundColor;
    }
    if (Array.isArray(borderColor)) {
      return borderColor[point.dataIndex];
    }

    return typeof borderColor === 'string' ? borderColor : theme.accent;
  }

  function renderBreakdownTooltip(context, rows, valueReader) {
    const tooltipModel = context.tooltip;
    const tooltip = getOrCreateTooltip(context.chart);

    if (tooltipModel.opacity === 0) {
      tooltip.style.opacity = 0;
      return;
    }

    const point = tooltipModel.dataPoints && tooltipModel.dataPoints[0];
    if (!point) {
      tooltip.style.opacity = 0;
      return;
    }

    const row = rows[point.dataIndex] || {};
    const breakdown = Array.isArray(row.breakdown) ? row.breakdown : [];
    const pointValue = tooltipPointValue(point, valueReader);
    const pointColor = tooltipPointColor(point);
    const grouped = groupedBreakdownSections(breakdown);
    const groupsHtml = grouped.sections.map(function (section, index) {
      const divider = index > 0 ? '<div class="chart-tooltip__divider"></div>' : '';
      const rowsHtml = section.rows.map(function (line) {
        return '<div class="chart-tooltip__row">' + escapeHtml(line) + '</div>';
      }).join('');

      return divider
        + '<div class="chart-tooltip__group-title"><strong>' + escapeHtml(section.label) + '</strong></div>'
        + rowsHtml;
    }).join('');
    const hiddenHtml = grouped.hiddenCount > 0
      ? '<div class="chart-tooltip__more">+' + grouped.hiddenCount + ' riviä</div>'
      : '';

    tooltip.innerHTML = ''
      + '<div class="chart-tooltip__title">' + escapeHtml(point.label) + '</div>'
      + '<div class="chart-tooltip__count">'
      +   '<span class="chart-tooltip__swatch" style="background:' + escapeHtml(pointColor) + '"></span>'
      +   '<span>' + escapeHtml(formatFiNumber(pointValue)) + ' havaintoa</span>'
      + '</div>'
      + groupsHtml
      + hiddenHtml;

    const bounds = context.chart.canvas.parentNode.getBoundingClientRect();
    const halfWidth = tooltip.offsetWidth / 2;
    const viewportWidth = document.documentElement.clientWidth;
    const x = Math.max(halfWidth + 8, Math.min(viewportWidth - halfWidth - 8, bounds.left + tooltipModel.caretX));
    tooltip.classList.toggle('chart-tooltip--below', bounds.top + tooltipModel.caretY < tooltip.offsetHeight + 20);
    tooltip.style.opacity = 1;
    tooltip.style.left = x - bounds.left + 'px';
    tooltip.style.top = tooltipModel.caretY + 'px';
  }

  function breakdownTooltipOptions(rows, valueReader) {
    return Object.assign({}, TOOLTIP_OPTS, {
      enabled: false,
      external: function (context) {
        renderBreakdownTooltip(context, rows, valueReader);
      }
    });
  }


  const dayFormat = new Intl.DateTimeFormat('fi-FI', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
  const monthFormat = new Intl.DateTimeFormat('fi-FI', { month: 'short', year: 'numeric', timeZone: 'UTC' });

  function bucketStart(value, granularity) {
    const date = new Date(value);
    date.setUTCHours(0, 0, 0, 0);
    if (granularity === 'month') date.setUTCDate(1);
    if (granularity === 'week') date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date;
  }

  function timelineBuckets(rows, payload) {
    const observed = Array.from(new Set(rows.map(row => row.bucket))).sort();
    const range = payload.filters?.observedAt || {};
    const granularity = payload.granularity;
    const start = bucketStart(range.from || observed[0], granularity);
    const end = bucketStart(range.to || observed.at(-1), granularity);
    const buckets = [];

    for (const date = start; date <= end && buckets.length <= 366;) {
      buckets.push(date.toISOString().slice(0, 10));
      if (granularity === 'month') date.setUTCMonth(date.getUTCMonth() + 1);
      else date.setUTCDate(date.getUTCDate() + (granularity === 'week' ? 7 : 1));
    }
    return buckets.length && buckets.length <= 366 ? buckets : observed;
  }

  function formatBucket(bucket, granularity) {
    return (granularity === 'month' ? monthFormat : dayFormat).format(new Date(bucket));
  }

  function trendFill({ chart }) {
    const { chartArea, ctx } = chart;
    if (!chartArea) return theme['fill-start'];
    const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    gradient.addColorStop(0, theme['fill-start']);
    gradient.addColorStop(1, theme['fill-end']);
    return gradient;
  }

  const peakLabel = {
    id: 'fishTimelinePeak',
    afterDatasetsDraw(chart) {
      const values = chart.data.datasets[0].data;
      const peak = Math.max(...values);
      if (!peak) return;
      const { x, y } = chart.getDatasetMeta(0).data[values.indexOf(peak)];
      const { ctx, chartArea } = chart;
      const label = formatFiNumber(peak);
      ctx.save();
      ctx.font = '600 12px ' + chartFont.family;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const width = ctx.measureText(label).width + 16;
      const left = Math.max(chartArea.left, Math.min(x - width / 2, chartArea.right - width));

      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.roundRect(left, y - 28, width, 20, 6);
      ctx.fill();
      ctx.fillStyle = theme.surface;
      ctx.fillText(label, left + width / 2, y - 18);

      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = theme.accent;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = theme.surface;
      ctx.stroke();
      ctx.restore();
    }
  };

  function renderTimeline(canvas, existing, payload) {
    const rows = payload?.data || [];
    if (!rows.length) return destroyIfExists(existing);

    const rowByDate = new Map(rows.map(row => [row.bucket, row]));
    const buckets = timelineBuckets(rows, payload);
    const data = buckets.map(bucket => rowByDate.get(bucket) || { bucket, count: 0 });
    const options = barOptions();
    options.layout = { padding: { top: 24, right: 6 } };
    options.interaction = { mode: 'index', intersect: false };
    options.plugins.tooltip = breakdownTooltipOptions(data, point => point.parsed.y);

    return renderChart(canvas, existing, {
      type: 'line',
      data: {
        labels: buckets.map(bucket => formatBucket(bucket, payload.granularity)),
        datasets: [{
          label: 'Havaintoja',
          data: data.map(row => row.count),
          borderColor: themeColor('accent'),
          backgroundColor: trendFill,
          borderWidth: 2.75,
          fill: true,
          pointRadius: data.length <= 20 ? 4 : 0,
          pointBackgroundColor: themeColor('accent'),
          pointBorderColor: themeColor('surface'),
          pointBorderWidth: 2,
          pointHoverRadius: 5
        }]
      },
      options,
      plugins: [peakLabel]
    });
  }

  function renderTimelineSpecies(canvas, existing, payload) {
    const data = (payload?.data || []).filter(row => row.group?.id);
    if (!data.length) return destroyIfExists(existing);

    const buckets = timelineBuckets(data, payload);
    const species = new Map();
    data.forEach(function (row) {
      const id = row.group.id;
      if (!species.has(id)) {
        species.set(id, { id, name: row.group.name || 'Tuntematon', counts: new Map(), total: 0 });
      }
      const entry = species.get(id);
      entry.counts.set(row.bucket, row.count);
      entry.total += row.count;
    });

    const entries = Array.from(species.values()).sort((a, b) => b.total - a.total);
    const datasets = entries.slice(0, 8).map(entry => ({
      label: entry.name,
      data: buckets.map(bucket => entry.counts.get(bucket) || 0),
      backgroundColor: speciesColor(entry.id),
      maxBarThickness: 54
    }));
    const remaining = entries.slice(8);
    if (remaining.length) {
      datasets.push({
        label: 'Muut (' + remaining.length + ')',
        data: buckets.map(bucket => remaining.reduce((sum, entry) => sum + (entry.counts.get(bucket) || 0), 0)),
        backgroundColor: '#8797ac',
        maxBarThickness: 54
      });
    }

    const options = barOptions({ stacked: true, legend: true });
    options.interaction = { mode: 'index', intersect: false };
    return renderChart(canvas, existing, {
      type: 'bar',
      data: { labels: buckets.map(bucket => formatBucket(bucket, payload.granularity)), datasets },
      options
    });
  }

  function formatShare(count, total) {
    const share = total ? count * 100 / total : 0;
    return formatFiNumber(share, share > 0 && share < 10 ? 1 : 0) + ' %';
  }

  const rankingLabels = {
    id: 'fishRankingLabels',
    beforeDatasetsDraw(chart) {
      const { ctx, chartArea } = chart;
      ctx.save();
      ctx.fillStyle = theme.track;
      chart.getDatasetMeta(0).data.forEach(function (row) {
        ctx.beginPath();
        ctx.roundRect(chartArea.left, row.y - 4, chartArea.width, 8, 4);
        ctx.fill();
      });
      ctx.restore();
    },
    afterDatasetsDraw(chart, args, options) {
      const { ctx } = chart;
      const values = chart.data.datasets[0].data;
      ctx.save();
      ctx.font = '560 13px ' + chartFont.family;
      ctx.textBaseline = 'middle';
      chart.getDatasetMeta(0).data.forEach(function (row, index) {
        const labelY = row.y - 18;
        const right = chart.chartArea.right;
        const left = chart.chartArea.left;
        const count = formatFiNumber(values[index]);
        const share = formatShare(values[index], options.total);
        const countRight = right - 60;
        const available = countRight - ctx.measureText(count).width - left - 12;
        let label = chart.data.labels[index];
        if (ctx.measureText(label).width > available) {
          while (label.length > 1 && ctx.measureText(label + '…').width > available) label = label.slice(0, -1);
          label += '…';
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = theme.text;
        ctx.fillText(label, left, labelY);
        ctx.textAlign = 'right';
        ctx.fillText(count, countRight, labelY);
        ctx.fillStyle = theme.axis;
        ctx.fillText(share, right, labelY);
      });
      ctx.restore();
    }
  };

  function renderRanking(canvas, existing, rows, labelFor, options = {}) {
    if (!rows.length) return destroyIfExists(existing);

    const labels = rows.map(labelFor);
    const values = rows.map(row => Number(row.count));
    const total = options.total ?? values.reduce((sum, value) => sum + value, 0);
    const chartOptions = barOptions({ horizontal: true });
    chartOptions.interaction = { mode: 'index', axis: 'y', intersect: false };
    chartOptions.scales.x = { display: false, min: 0, max: total || 1 };
    chartOptions.scales.y.display = false;
    chartOptions.layout = { padding: { top: 12, right: 2, left: 2 } };
    chartOptions.plugins.fishRankingLabels = { total };
    chartOptions.plugins.tooltip = options.breakdown ? breakdownTooltipOptions(rows) : {
      ...TOOLTIP_OPTS,
      callbacks: {
        label: ctx => formatFiNumber(ctx.parsed.x) + ' havaintoa · ' + formatShare(ctx.parsed.x, total)
      }
    };
    canvas.setAttribute('aria-description', rows.slice(0, 10).map((row, index) =>
      labels[index] + ': ' + formatFiNumber(row.count) + ', ' + formatShare(row.count, total)
    ).join('; '));

    return renderChart(canvas, existing, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: options.color ? rows.map(options.color) : themeColor('accent'),
          borderRadius: 4, borderSkipped: false, barThickness: 8
        }]
      },
      options: chartOptions,
      plugins: [rankingLabels]
    }, Math.max(105, 12 + rows.length * 48));
  }

  function rankedRows(payload) {
    return (payload?.data || []).filter(row => row.count > 0).sort((a, b) => b.count - a.count);
  }

  function renderTopSpecies(canvas, existing, payload, topN) {
    const allSpecies = rankedRows(payload).filter(row => row.species?.id);
    const total = allSpecies.reduce((sum, row) => sum + Number(row.count), 0);
    return renderRanking(canvas, existing, allSpecies.slice(0, topN || 10), row => row.species.finnishName, {
      total, color: row => speciesColor(row.species.id)
    });
  }

  function renderSortingUnits(canvas, existing, payload) {
    return renderRanking(canvas, existing, rankedRows(payload), row => row.sortingUnit?.name || 'Tuntematon', { breakdown: true });
  }

  function renderCatchLocations(canvas, existing, payload) {
    return renderRanking(canvas, existing, rankedRows(payload), row => row.catchLocation?.name || 'Tuntematon', { breakdown: true });
  }

  function renderBatches(canvas, existing, payload) {
    return renderRanking(canvas, existing, rankedRows(payload), row => row.batch?.code || 'Tuntematon', { breakdown: true });
  }

  function renderSex(canvas, existing, payload) {
    return renderRanking(canvas, existing, rankedRows(payload), row => SEX_LABELS[row.sex] || row.sex, {
      color: row => SEX_COLORS[row.sex] || SEX_COLORS.unknown
    });
  }

  function renderHistogram(canvas, existing, payload, unit) {
    const bins = payload?.data?.bins || [];
    if (!bins.length) return destroyIfExists(existing);

    const labels = bins.map(function (bin) {
      const start = formatFiNumber(bin.binStart, 0);
      const end = formatFiNumber(bin.binEnd, 0);
      return start === end ? start : start + '–' + end;
    });
    const options = barOptions();
    options.scales.x.title = { display: true, text: unit, color: themeColor('axis'), font: chartFont };
    options.scales.x.ticks.maxTicksLimit = 5;
    options.scales.x.ticks.callback = index => formatFiNumber(bins[index].binStart, 0);
    options.plugins.tooltip = {
      ...TOOLTIP_OPTS,
      callbacks: { label: ctx => formatFiNumber(ctx.parsed.y) + ' havaintoa' }
    };

    return renderChart(canvas, existing, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: bins.map(bin => bin.count),
          backgroundColor: themeColor('accent'),
          borderRadius: 3, borderSkipped: false,
          barPercentage: 0.94, categoryPercentage: 1
        }]
      },
      options
    });
  }

  function renderCatchLocationSpeciesComparison(canvas, existing, payload, metric) {
    const metricConfig = comparisonMetricConfig(metric);
    const rows = ((payload && payload.data && payload.data.speciesByCatchLocation) || [])
      .filter(function (row) {
        return row.catchLocation && row.catchLocation.id && row.species && row.species.id;
      })
      .map(function (row) {
        return Object.assign({}, row, {
          metricValue: comparisonMetricValue(row, metric)
        });
      })
      .filter(function (row) {
        return row.metricValue !== null
          && row.metricValue !== undefined
          && Number.isFinite(row.metricValue);
      });

    if (!rows.length) {
      return destroyIfExists(existing);
    }

    const locationMap = new Map();
    const speciesMap = new Map();
    const values = new Map();

    rows.forEach(function (row) {
      if (!locationMap.has(row.catchLocation.id)) {
        locationMap.set(row.catchLocation.id, {
          id: row.catchLocation.id,
          name: row.catchLocation.name || 'Tuntematon'
        });
      }

      if (!speciesMap.has(row.species.id)) {
        speciesMap.set(row.species.id, {
          id: row.species.id,
          name: row.species.finnishName || 'Tuntematon',
          total: 0
        });
      }

      speciesMap.get(row.species.id).total += row.metricValue || 0;
      values.set(row.catchLocation.id + '|' + row.species.id, row.metricValue);
    });

    const locations = Array.from(locationMap.values()).sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
    const species = Array.from(speciesMap.values()).sort(function (a, b) {
      if (b.total !== a.total) {
        return b.total - a.total;
      }
      return a.name.localeCompare(b.name);
    });

    const datasets = species.map(function (entry) {
      return {
        label: entry.name,
        data: locations.map(function (location) {
          const value = values.get(location.id + '|' + entry.id);
          return value === undefined ? null : value;
        }),
        backgroundColor: speciesColor(entry.id),
        borderRadius: 3,
        borderSkipped: false,
        maxBarThickness: metricConfig.stacked ? 24 : 14,
        stack: metricConfig.stacked ? 'comparison' : undefined
      };
    });

    const options = barOptions({
      horizontal: true, stacked: metricConfig.stacked, legend: species.length > 1,
      unit: metricConfig.axisLabel, decimals: metricConfig.decimals
    });
    options.plugins.tooltip = Object.assign({}, TOOLTIP_OPTS, {
      callbacks: {
        label: function (ctx) {
          return ctx.dataset.label + ': ' + formatComparisonValue(ctx.parsed.x, metric);
        }
      }
    });
    const rowHeight = metricConfig.stacked ? 36 : 20 + species.length * 14;
    return renderChart(canvas, existing, {
      type: 'bar',
      data: {
        labels: locations.map(function (location) { return location.name; }),
        datasets: datasets
      },
      options: options
    }, Math.max(250, locations.length * rowHeight + 75));
  }

  function renderCatchLocationSexComparison(canvas, existing, payload) {
    const rows = ((payload && payload.data && payload.data.sexByCatchLocation) || [])
      .filter(function (row) {
        return row.catchLocation && row.catchLocation.id && row.count > 0;
      });

    if (!rows.length) {
      return destroyIfExists(existing);
    }

    const locationMap = new Map();
    const counts = new Map();

    rows.forEach(function (row) {
      const locationId = row.catchLocation.id;
      const sex = row.sex || 'unknown';
      if (!locationMap.has(locationId)) {
        locationMap.set(locationId, {
          id: locationId,
          name: row.catchLocation.name || 'Tuntematon',
          total: 0
        });
      }
      locationMap.get(locationId).total += Number(row.count || 0);
      counts.set(locationId + '|' + sex, Number(row.count || 0));
    });

    const locations = Array.from(locationMap.values())
      .filter(function (location) { return location.total > 0; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });

    if (!locations.length) {
      return destroyIfExists(existing);
    }

    const sexes = ['male', 'female', 'unknown'].filter(sex =>
      locations.some(location => counts.get(location.id + '|' + sex))
    );
    const datasets = sexes.map(function (sex) {
      const rawCounts = locations.map(function (location) {
        return counts.get(location.id + '|' + sex) || 0;
      });

      return {
        label: SEX_LABELS[sex] || sex,
        data: locations.map(function (location, index) {
          return location.total > 0 ? (rawCounts[index] / location.total) * 100 : 0;
        }),
        rawCounts: rawCounts,
        backgroundColor: SEX_COLORS[sex] || '#a0aec0',
        borderRadius: 3,
        borderSkipped: false,
        maxBarThickness: 24,
        stack: 'sex'
      };
    });

    const options = barOptions({ horizontal: true, stacked: true, legend: true, unit: 'Osuus havainnoista (%)' });
    options.plugins.tooltip = Object.assign({}, TOOLTIP_OPTS, {
      callbacks: {
        label: function (ctx) {
          const count = ctx.dataset.rawCounts[ctx.dataIndex] || 0;
          return ctx.dataset.label + ': ' + formatFiNumber(ctx.parsed.x, 1) + ' % (' + formatFiNumber(count) + ' kpl)';
        }
      }
    });
    options.scales.x.max = 100;
    return renderChart(canvas, existing, {
      type: 'bar',
      data: {
        labels: locations.map(function (location) { return location.name; }),
        datasets: datasets
      },
      options: options
    }, Math.max(250, locations.length * 36 + 75));
  }

  function renderScatter(canvas, existing, observations) {
    const groups = new Map();

    observations.forEach(function (obs) {
      if (obs.lengthMm == null || obs.weightG == null) {
        return;
      }
      const key = obs.species?.id || null;
      const name = obs.species && obs.species.finnishName ? obs.species.finnishName : 'Tuntematon';
      if (!groups.has(key)) {
        groups.set(key, { id: key, name: name, points: [] });
      }
      groups.get(key).points.push({
        x: obs.lengthMm,
        y: obs.weightG,
        sex: obs.sex || 'unknown'
      });
    });

    const datasets = Array.from(groups.values())
      .sort(function (a, b) { return b.points.length - a.points.length; })
      .map(function (g) {
        const color = speciesColor(g.id);
        return {
          label: g.name,
          data: g.points,
          backgroundColor: color + 'a6',
          borderColor: color,
          pointRadius: 3.5,
          pointHoverRadius: 6
        };
      });

    if (!datasets.length) {
      return destroyIfExists(existing);
    }

    const options = barOptions({ legend: datasets.length > 1 });
    options.scales.x = { ...valueScale('Pituus (mm)'), beginAtZero: false };
    options.scales.y = valueScale('Paino (g)');
    options.interaction = { mode: 'nearest', intersect: true };
    options.plugins.tooltip = {
      ...TOOLTIP_OPTS,
      callbacks: {
        label(ctx) {
          const sex = SEX_LABELS_LOWER[ctx.raw.sex] || 'ei tiedossa';
          return ctx.dataset.label + ', ' + sex + ': ' + formatFiNumber(ctx.parsed.x) + ' mm, ' + formatFiNumber(ctx.parsed.y) + ' g';
        }
      }
    };
    return renderChart(canvas, existing, {
      type: 'scatter',
      data: { datasets: datasets },
      options
    });
  }

  window.DashboardCharts = {
    PALETTE: PALETTE,
    setSpeciesPalette: setSpeciesPalette,
    destroyIfExists: destroyIfExists,
    renderTimeline: renderTimeline,
    renderTimelineSpecies: renderTimelineSpecies,
    renderTopSpecies: renderTopSpecies,
    renderSortingUnits: renderSortingUnits,
    renderCatchLocations: renderCatchLocations,
    renderBatches: renderBatches,
    renderSex: renderSex,
    renderHistogram: renderHistogram,
    renderCatchLocationSpeciesComparison: renderCatchLocationSpeciesComparison,
    renderCatchLocationSexComparison: renderCatchLocationSexComparison,
    renderScatter: renderScatter
  };
})();
