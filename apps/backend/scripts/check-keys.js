const { ContainerRegistrationKeys } = require('@medusajs/framework/utils');

async function checkKeys({ container }) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({ entity: 'app', fields: ['id', 'title', 'type'] });
  console.log('All API keys:', JSON.stringify(data, null, 2));
}

module.exports.default = checkKeys;