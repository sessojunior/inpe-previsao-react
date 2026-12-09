import { useQuery } from "@tanstack/react-query";

import Chart from "./Chart";
import {
  createMeteogramQuery,
  getMeteogramViewState,
} from "../lib/forecastQueries";

export default function Charts({ date, urlCharts, urlCsv }) {
  const query = useQuery(createMeteogramQuery(urlCharts, urlCsv));
  const viewState = getMeteogramViewState({
    data: query.data,
    isPending: query.isPending,
    error: query.error,
    date,
  });

  if (viewState.status === "loading") {
    return <div className="text-center pt-4">Carregando...</div>;
  }

  if (viewState.status === "error") {
    return (
      <div className="text-center pt-4" role="status">
        {viewState.message}
      </div>
    );
  }

  const { dataCharts, dataCsv } = viewState;

  // Tipos de charts:
  // tempPressPrec - Temperatura, pressão e precipitação
  // tempMinMaxMedia - Temperatura mínima, maxima e média
  // press - Pressão
  // prec - Precipitação
  // wind - Vento
  // ur - Umidade relativa
  // cloud - Nuvens
  // co - Monóxido de carbono
  // pm25 - Material micro-particulado
  // csvCo - Heatmap de monóxido de carbono
  // csvPm25 - Heatmap de material micro-particulado
  // csvNox - Heatmap de óxido de nitrogenio
  // csvWind - Vector plot de vento
  // csvWindCo - Heatmap e vector plot de vento e monóxido de carbono
  // csvWindPm25 - Heatmap e vector plot de vento e material micro-particulado
  // csvWindNox - Heatmap e vector plot de vento e óxido de nitrogenio

  return (
    <div>
      {dataCharts !== null && (
        <>
          <Chart date={date} dataCharts={dataCharts} product="tempPressPrec" />
          <Chart
            date={date}
            dataCharts={dataCharts}
            product="tempMinMaxMedia"
          />
          <Chart date={date} dataCharts={dataCharts} product="press" />
          <Chart date={date} dataCharts={dataCharts} product="prec" />
          <Chart date={date} dataCharts={dataCharts} product="wind" />
          <Chart date={date} dataCharts={dataCharts} product="ur" />
          <Chart date={date} dataCharts={dataCharts} product="cloud" />
          <Chart date={date} dataCharts={dataCharts} product="co" />
          <Chart date={date} dataCharts={dataCharts} product="pm25" />
        </>
      )}
      {dataCsv !== null && (
        <>
          {/* <Chart date={date} dataCsv={dataCsv} product="csvCo" />
          <Chart date={date} dataCsv={dataCsv} product="csvPm25" />
          <Chart date={date} dataCsv={dataCsv} product="csvNox" />
          <Chart date={date} dataCsv={dataCsv} product="csvWind" /> */}
          <Chart date={date} dataCsv={dataCsv} product="csvWindCo" />
          <Chart date={date} dataCsv={dataCsv} product="csvWindPm25" />
          <Chart date={date} dataCsv={dataCsv} product="csvWindNox" />
        </>
      )}
    </div>
  );
}
