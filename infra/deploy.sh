#!/usr/bin/env bash
set -euo pipefail

subscription_id="${AZURE_SUBSCRIPTION_ID:-16493de8-759c-43ab-803f-76c0e913275a}"
resource_group="${AZURE_RESOURCE_GROUP:-rg-mcc-portal-demo}"
location="${AZURE_LOCATION:-uaenorth}"
suffix="${AZURE_NAME_SUFFIX:-$(printf '%s' "$subscription_id" | shasum -a 256 | cut -c1-8)}"
registry="${AZURE_CONTAINER_REGISTRY:-mccportal${suffix}}"
web_app="${AZURE_WEB_APP:-mcc-portal-${suffix}}"
image_tag="${IMAGE_TAG:-$(date -u +%Y%m%d%H%M%S)}"

az account set --subscription "$subscription_id"

deployment_json="$(az deployment sub create \
  --name "mcc-portal-${image_tag}" \
  --location "$location" \
  --template-file "$(dirname "$0")/main.bicep" \
  --parameters \
    location="$location" \
    resourceGroupName="$resource_group" \
    containerRegistryName="$registry" \
    webAppName="$web_app" \
    imageTag="$image_tag" \
  --output json)"

login_server="$(az acr show --resource-group "$resource_group" --name "$registry" --query loginServer -o tsv)"
az acr build \
  --registry "$registry" \
  --image "mcc-portal:${image_tag}" \
  "$(cd "$(dirname "$0")/.." && pwd)"

az webapp config container set \
  --resource-group "$resource_group" \
  --name "$web_app" \
  --container-image-name "${login_server}/mcc-portal:${image_tag}" \
  --container-registry-url "https://${login_server}" \
  --output none
az webapp restart --resource-group "$resource_group" --name "$web_app"

printf '%s\n' "$deployment_json" | jq -r '.properties.outputs.url.value'
