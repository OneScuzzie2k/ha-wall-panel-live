export const DOORBELL_EVENT = 'wall_panel_doorbell';

// Both real entity changes and the backend test use this controller. A second
// ring extends the viewing time without losing the room behind the overlay.
export function createDoorbellController({show, hide, schedule=setTimeout, cancel=clearTimeout}) {
  let timer;
  return {
    ring(camera, seconds=20) {
      if (!camera) throw new Error('Select a doorbell camera in screen settings first.');
      if (timer !== undefined) cancel(timer);
      show(camera);
      timer=schedule(() => {timer=undefined;hide();}, Math.max(5,Math.min(120,Number(seconds)||20))*1000);
    },
    close() {if(timer!==undefined)cancel(timer);timer=undefined;hide();},
    dispose() {if(timer!==undefined)cancel(timer);timer=undefined;}
  };
}
