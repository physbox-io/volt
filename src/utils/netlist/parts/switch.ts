import type { PartEmitter } from '../part';

export const switchPart: PartEmitter = {
  emit: (node, { net }) => {
    const isOpen = node.data.isOpen !== false;
    const switchType = (node.data.switchType as string) || 'spst';

    if (switchType === 'spdt') {
      const noRes = isOpen ? '1e12' : '0.01';
      const ncRes = isOpen ? '0.01' : '1e12';
      return (
        `R_${node.id}_no ${net('in')} ${net('out')} ${noRes}\n` +
        `R_${node.id}_nc ${net('in')} ${net('nc')} ${ncRes}\n`
      );
    }

    const res = isOpen ? '1e12' : '0.01';
    return `R_${node.id} ${net('in')} ${net('out')} ${res}\n`;
  },
};
