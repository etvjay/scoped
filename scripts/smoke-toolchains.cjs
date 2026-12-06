async function main() {
  for (const pkg of ['@hashgraph/sdk', '@hashgraph/hedera-agent-kit', '@ensdomains/ensjs',
    '@tachibtc/tachi-sdk-ts', '@bloxchain/sdk', 'viem']) {
    await import(pkg);
    console.log('Loaded', pkg);
  }
  for (const pkg of ['sdk-core', 'v2-sdk', 'v3-sdk', 'v4-sdk']) {
    require('@uniswap/' + pkg);
    console.log('Loaded @uniswap/' + pkg);
  }
  const catalog = require('@bloxchain/contracts/official-deployed-addresses.json');
  require('node:assert/strict').ok(Object.keys(catalog).length);
  console.log('Read Bloxchain deployment catalog');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
