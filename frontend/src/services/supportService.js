import api, { unwrap } from '../utils/api';

const supportService = {
  contact: ({ name, email, message }) => unwrap(api.post('/api/support/contact', { name, email, message })),
};

export default supportService;
