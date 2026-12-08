<script>
  import { onMount } from 'svelte';

  /** @type {{ deret: Array<{tanggal: string, omzetSen: number, labaKotorSen: number}>, judulOmzet?: string }} */
  let { deret = [], judulOmzet = 'Omzet' } = $props();

  let wadah;
  let grafik = null;

  const formatRupiah = (sen) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(sen / 100);

  const ringkas = (nilai) => {
    if (nilai >= 1_000_000) return `${(nilai / 1_000_000).toFixed(1).replace('.', ',')} jt`;
    if (nilai >= 1_000) return `${Math.round(nilai / 1_000)} rb`;
    return String(Math.round(nilai));
  };

  const labelTanggal = (iso) => {
    if (!iso) return '';
    const tanggal = new Date(`${iso}T00:00:00+07:00`);
    return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', timeZone: 'Asia/Jakarta' }).format(tanggal);
  };

  onMount(async () => {
    const echarts = await import('echarts/core');
    const { LineChart } = await import('echarts/charts');
    const { GridComponent, TooltipComponent, LegendComponent } = await import('echarts/components');
    const { CanvasRenderer } = await import('echarts/renderers');

    echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

    const kurangiGerak = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    grafik = echarts.init(wadah, null, { renderer: 'canvas' });
    grafik.setOption({
      animation: !kurangiGerak,
      grid: { left: 8, right: 18, top: 28, bottom: 4, containLabel: true },
      legend: {
        show: true,
        right: 0,
        top: 0,
        icon: 'roundRect',
        itemWidth: 9,
        itemHeight: 9,
        textStyle: { color: '#697586', fontSize: 11, fontFamily: 'Plus Jakarta Sans Variable, sans-serif' },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#172033',
        borderWidth: 0,
        padding: [8, 10],
        textStyle: { color: '#ffffff', fontSize: 12 },
        valueFormatter: (v) => formatRupiah(v),
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: deret.map((d) => labelTanggal(d.tanggal)),
        axisLine: { lineStyle: { color: '#E4E7EC' } },
        axisTick: { show: false },
        axisLabel: { color: '#697586', fontSize: 10.5, hideOverlap: true, align: 'center' },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#F1F3F7' } },
        axisLabel: {
          color: '#697586',
          fontSize: 10.5,
          formatter: (v) => ringkas(v / 100),
        },
      },
      series: [
        {
          name: judulOmzet,
          type: 'line',
          smooth: 0.25,
          symbol: 'circle',
          symbolSize: 5,
          showSymbol: false,
          data: deret.map((d) => d.omzetSen),
          lineStyle: { width: 2, color: '#F28C28' },
          itemStyle: { color: '#F28C28' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(242,140,40,0.18)' },
                { offset: 1, color: 'rgba(242,140,40,0.01)' },
              ],
            },
          },
        },
        {
          name: 'Laba kotor',
          type: 'line',
          smooth: 0.25,
          showSymbol: false,
          data: deret.map((d) => d.labaKotorSen),
          lineStyle: { width: 1.8, color: '#172B4D', type: 'dashed' },
          itemStyle: { color: '#172B4D' },
        },
      ],
    });

    const aturUlang = () => grafik?.resize();
    window.addEventListener('resize', aturUlang);
    return () => {
      window.removeEventListener('resize', aturUlang);
      grafik?.dispose();
    };
  });
</script>

<div class="h-[250px] w-full" bind:this={wadah} role="img" aria-label="Grafik penjualan dan laba kotor harian"></div>
