import api, { unwrap } from '../utils/api';

const progressService = {
  dashboard: () =>
    unwrap(api.get('/api/progress/dashboard', { params: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone } })).then(
      (r) => r.data
    ),
};

export default progressService;
