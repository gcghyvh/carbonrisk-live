declare module "plotly.js-dist-min" {
  import type * as PlotlyType from "plotly.js";
  export const newPlot: typeof PlotlyType.newPlot;
  export const react: typeof PlotlyType.react;
  export const purge: typeof PlotlyType.purge;
  const PlotlyDefault: typeof PlotlyType;
  export default PlotlyDefault;
}
