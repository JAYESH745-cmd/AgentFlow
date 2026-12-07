import { lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import type { LookupFunction } from 'node:net';

const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
] as const) blocked.addSubnet(address, prefix, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family !== 6) return false;
  // Only global unicast IPv6 addresses are eligible. Mapped IPv4 addresses,
  // private, link-local and multicast addresses are rejected by this range.
  const first = parseInt(address.split(':')[0], 16);
  return first >= 0x2000 && first <= 0x3fff && !blocked.check(address, 'ipv6');
}

export function validateTargetUrl(url: URL): void {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Only HTTP(S) URLs without embedded credentials are supported');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) throw new Error('Private or reserved addresses are not allowed');
}

// Resolve at connection time and return the checked address to the socket. This
// prevents a second DNS lookup from changing the destination after validation.
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
    if (error) return callback(error, '', 0);
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      return callback(new Error('Private or reserved addresses are not allowed'), '', 0);
    }
    if (typeof options === 'object' && options.all) {
      return callback(null, addresses);
    }
    const requestedFamily = typeof options === 'object' ? options.family : options;
    const selected = addresses.find(item => !requestedFamily || item.family === requestedFamily);
    if (!selected) return callback(new Error('No matching public address'), '', 0);
    return callback(null, selected.address, selected.family);
  });
};
