function chooseImage(camera, callback) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  if (camera) input.setAttribute('capture', 'environment')
  input.onchange = () => {
    const file = input.files?.[0]
    if (!file) return callback({ didCancel: true })
    callback({ assets: [{ uri: URL.createObjectURL(file), fileName: file.name, type: file.type, file }] })
  }
  input.click()
}

export const launchImageLibrary = (_options, callback) => chooseImage(false, callback)
export const launchCamera = (_options, callback) => chooseImage(true, callback)
