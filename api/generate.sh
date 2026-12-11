#!/bin/sh
set -eu

output_dir=$1
controller=$2
client=$3

npx tsp compile main.tsp --warn-as-error --output-dir "$output_dir"
dotnet nswag openapi2cscontroller /input:"$output_dir/openapi.yaml" /output:"$controller" \
  /jsonlibrary:SystemTextJson /jsonlibraryversion:10.0 /namespace:Backend.Generated \
  /controllerstyle:Partial /controllertarget:AspNetCore /usecancellationtoken:true \
  /useactionresulttype:true /generatenullablereferencetypes:true \
  /operationgenerationmode:MultipleClientsFromFirstTagAndOperationId
npx ng-openapi-gen --input "$output_dir/openapi.yaml" --output "$client"
