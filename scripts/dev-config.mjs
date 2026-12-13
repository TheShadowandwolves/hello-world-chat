export function developmentConfig(env = process.env) {
  function port(value, fallback, name) {
    const input = value ?? String(fallback);
    if (!/^[1-9]\d*$/.test(input) || Number(input) > 65535) {
      throw new Error(`${name} must be a port number from 1 to 65535.`);
    }
    return Number(input);
  }
  const apiPort = port(env.HWC_DEV_API_PORT, 4181, 'HWC_DEV_API_PORT');
  const uiPort = port(env.HWC_DEV_PORT, 5174, 'HWC_DEV_PORT');
  if (apiPort === uiPort) throw new Error('HWC development API and page need different ports.');
  return {
    apiPort, uiPort,
    apiOrigin: `http://127.0.0.1:${apiPort}`,
    uiOrigin: `http://127.0.0.1:${uiPort}`,
  };
}
