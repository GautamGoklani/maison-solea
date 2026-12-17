update catalog set data=data || '{"name":"Maison Solea"}'
where kind='settings' and data->>'name'='Aavara Retreat';
update catalog set data=data || '{"email":"hello@maisonsolea.example"}'
where kind='settings' and data->>'email'='hello@aavara.example';
