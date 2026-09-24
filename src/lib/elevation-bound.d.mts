export function elevationHolds(
  session: { isElevated?: boolean; _elevWs?: number } | null | undefined,
  activeWsCookie: string | number | null | undefined,
): boolean;
export function mustEndElevationOnWrite(
  session: { _elevWs?: number } | null | undefined,
  nextWsId: number,
): boolean;
