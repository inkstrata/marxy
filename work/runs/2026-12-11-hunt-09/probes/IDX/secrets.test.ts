import { test } from 'node:test';
import { fileTypeFor, isSecretName, searchSkipReason, noteContent } from '../../../../../packages/core/src/kind/registry.ts';
test('secrets', () => {
  const names = ['.env','.ENV','.env.local','.env.production.local','prod.env','.flaskenv','.npmrc','.NPMRC','.netrc','_netrc','.pgpass','.git-credentials','.pypirc','.envrc','id_rsa','id_ed25519','id_rsa.pub','id_ecdsa_sk','server.pem','a.key','a.KEY','x.ppk','c.crt','c.cer','c.der','.aws/credentials','credentials','x/.aws/credentials','.yarnrc.yml','.dockercfg','.docker/config.json','secrets.yaml','secrets.json','.htpasswd','a.p12','a.pfx','a.jks','a.keystore','a.gpg','a.asc','a.kdbx','.env.example','.env.md','.env.txt','terraform.tfvars','a.tfstate','.vault_pass','token.txt','.npmrc.bak','_authToken','.s3cfg','.boto','.my.cnf','.pgpass.txt','.envrc.local','config.local.env','service-account.json','.ssh/config','.ssh/known_hosts','.ssh/authorized_keys','id_rsa.bak','id_dsa'];
  for (const n of names) { const p = '/r/' + n; const t = fileTypeFor(p); console.log(n.padEnd(26), 'secret=', String(isSecretName(p)).padEnd(5), 'searchable=', String(t.searchable).padEnd(5), searchSkipReason(t)); }
});
