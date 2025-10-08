const fetchByRole = ({ user, filters }) => {
    const { userId, clientId, role } = user;
  
    if (role !== 'superadmin') {
      filters.clientId = clientId ?? userId;
    }
  console.log(filters)
    return filters;
  };
  
export default fetchByRole;