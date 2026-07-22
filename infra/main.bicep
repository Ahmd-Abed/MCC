targetScope = 'subscription'

@description('Azure region for all resources.')
param location string = 'uaenorth'

@description('Resource group to create.')
param resourceGroupName string = 'rg-mcc-portal-demo'

@description('Globally unique lowercase Azure Container Registry name.')
param containerRegistryName string

@description('Globally unique App Service name.')
param webAppName string

@description('Container image tag App Service should run.')
param imageTag string = 'latest'

resource resourceGroup 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: resourceGroupName
  location: location
}

module application 'resources.bicep' = {
  name: 'mcc-portal-resources'
  scope: resourceGroup
  params: {
    location: location
    containerRegistryName: containerRegistryName
    webAppName: webAppName
    imageTag: imageTag
  }
}

output resourceGroupName string = resourceGroup.name
output containerRegistryName string = application.outputs.containerRegistryName
output webAppName string = application.outputs.webAppName
output url string = application.outputs.url
